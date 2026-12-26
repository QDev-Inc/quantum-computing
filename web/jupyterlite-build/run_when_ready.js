/*
 * Runs a cell asked for before the kernel exists, instead of dropping it.
 *
 * JupyterLab drops these silently. CodeCell.execute returns without a word when
 * the notebook has no kernel connection yet, and the connection appears some
 * time after the notebook does: as long as it takes to fetch and start the
 * kernel's own script. A learner on a slow link who pressed Run in that window
 * saw nothing happen, and the kernel then sat at "Idle" with every cell "[ ]:".
 * The browser tests hit the same window on a busy runner, as 150 s of no output.
 *
 * JupyterLab has a plugin whose one job is running a cell
 * (INotebookCellExecutor). This provides that token with an executor that
 * waits for the notebook's first kernel to be there, then hands the cell to
 * JupyterLab's own runCell. While it waits the cell shows "[*]:", as any
 * queued cell does.
 *
 * It is a prebuilt JupyterLab extension written by hand, since one file needs
 * no bundler: a module-federation container with init(sharedScope) and
 * get(module). finalize_lab.py copies it into the lab output and lists it in
 * the config. It is registered after the built-in executor and so replaces it;
 * the built-in one is left enabled, so that if this file ever failed to load
 * the lab would still run cells, as it did before.
 */
(function () {
  "use strict";

  var NAME = "quantum-learner-lab";
  var shared = null;

  function sharedModule(name) {
    var versions = (shared && shared[name]) || {};
    var version = Object.keys(versions)[0];
    if (!version) return Promise.reject(new Error(NAME + ": the lab does not share " + name));
    return Promise.resolve(versions[version].get()).then(function (factory) {
      return factory();
    });
  }

  function hasKernel(sessionContext) {
    return !!(sessionContext.session && sessionContext.session.kernel);
  }

  /** The executor, over JupyterLab's own runCell. */
  function executorOver(runCell) {
    return {
      runCell: function (options) {
        var cell = options.cell;
        var sessionContext = options.sessionContext;
        if (cell.model.type !== "code" || !sessionContext || hasKernel(sessionContext)) {
          return runCell(options);
        }
        // Resolves once the notebook's first attempt to start a kernel is over,
        // whether it worked or not. After that it is already resolved, so a
        // notebook whose kernel was shut down on purpose waits for nothing.
        if (!sessionContext.isReady && cell.model.sharedModel.getSource().trim()) {
          cell.model.executionState = "running";
        }
        return sessionContext.ready.then(function () {
          return cell.isDisposed ? false : runCell(options);
        });
      },
    };
  }

  window._JUPYTERLAB = window._JUPYTERLAB || {};
  window._JUPYTERLAB[NAME] = {
    init: function (scope) {
      shared = scope;
    },
    get: function () {
      return sharedModule("@jupyterlab/notebook").then(function (notebook) {
        var plugin = {
          id: NAME + ":run-when-ready",
          description: "Runs a cell asked for before the kernel exists, once it does.",
          autoStart: true,
          provides: notebook.INotebookCellExecutor,
          activate: function () {
            return Object.freeze(executorOver(notebook.runCell));
          },
        };
        return function () {
          return { __esModule: true, default: plugin };
        };
      });
    },
  };
})();
