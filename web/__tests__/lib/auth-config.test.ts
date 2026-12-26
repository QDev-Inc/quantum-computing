/**
 * @jest-environment jsdom
 */
import {
  amplifyAuthConfig,
  cognitoConfig,
  hostedLogoutUrl,
  isAccountRequired,
  isAuthConfigured,
} from "@/lib/auth-config";

interface AmplifyAuthShape {
  Auth: {
    Cognito: {
      userPoolId: string;
      userPoolClientId: string;
      loginWith: {
        oauth: {
          domain: string;
          scopes: string[];
          redirectSignIn: string[];
          redirectSignOut: string[];
          responseType: string;
        };
      };
    };
  };
}

const VARS = {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_abc123",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "client123",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};

function setAll() {
  for (const [k, v] of Object.entries(VARS)) process.env[k] = v;
}
function clearAll() {
  for (const k of [...Object.keys(VARS), "NEXT_PUBLIC_REQUIRE_ACCOUNT"]) delete process.env[k];
}

describe("auth-config", () => {
  beforeEach(clearAll);
  afterEach(clearAll);

  it("isAuthConfigured is false when no vars are set", () => {
    expect(isAuthConfigured()).toBe(false);
    expect(cognitoConfig()).toBeNull();
    expect(amplifyAuthConfig()).toBeNull();
  });

  it("isAuthConfigured is false when any single var is missing", () => {
    setAll();
    delete process.env.NEXT_PUBLIC_AWS_REGION;
    expect(isAuthConfigured()).toBe(false);
    expect(cognitoConfig()).toBeNull();
  });

  it("cognitoConfig returns the four values when all are set", () => {
    setAll();
    expect(isAuthConfigured()).toBe(true);
    expect(cognitoConfig()).toEqual({
      userPoolId: "us-east-2_abc123",
      userPoolClientId: "client123",
      domain: "auth.example.com",
      region: "us-east-2",
    });
  });

  it("takes the sign-in address as QDEV's stack prints it, or as a bare host", () => {
    setAll();
    process.env.NEXT_PUBLIC_COGNITO_DOMAIN = "https://auth.example.com/";
    expect(cognitoConfig()?.domain).toBe("auth.example.com");
  });

  it("amplifyAuthConfig builds an Amplify Auth.Cognito object with oauth + callback URLs", () => {
    setAll();
    const cfg = amplifyAuthConfig() as unknown as AmplifyAuthShape;
    const cognito = cfg.Auth.Cognito;
    expect(cognito.userPoolId).toBe("us-east-2_abc123");
    expect(cognito.userPoolClientId).toBe("client123");
    expect(cognito.loginWith.oauth.domain).toBe(
      "auth.example.com"
    );
    expect(cognito.loginWith.oauth.scopes).toEqual(["openid", "profile"]);
    expect(cognito.loginWith.oauth.responseType).toBe("code");
    expect(cognito.loginWith.oauth.redirectSignIn).toEqual(["http://localhost/auth/callback"]);
    expect(cognito.loginWith.oauth.redirectSignOut).toEqual(["http://localhost/"]);
  });

  it("signing out loads QDEV's logout page, to come back to the home page", () => {
    expect(hostedLogoutUrl()).toBeNull();
    setAll();
    // Exact: the app client on the member pool must list this logout address.
    expect(hostedLogoutUrl()).toBe(
      "https://auth.example.com/logout?client_id=client123&logout_uri=http%3A%2F%2Flocalhost%2F",
    );
  });

  it("turning sign-in on asks nobody for an account; its own setting does, and only with sign-in on", () => {
    setAll();
    expect(isAccountRequired()).toBe(false);
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "true";
    expect(isAccountRequired()).toBe(false);
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "1";
    expect(isAccountRequired()).toBe(true);
    delete process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
    expect(isAccountRequired()).toBe(false);
  });
});
