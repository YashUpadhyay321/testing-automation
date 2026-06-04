import { createContext, useContext, useEffect, useMemo, useState } from "react";

const USER_KEY = "wtp_user_v1";
const TOKEN_KEY = "wtp_token";

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          name: typeof parsed.name === "string" ? parsed.name : "",
          email: typeof parsed.email === "string" ? parsed.email : "",
        };
      }
    }
  } catch {
    // fall through to token fallback
  }

  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    return {
      name: "User",
      email: "demo@webtestpro.dev",
    };
  }

  return null;
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredUser());

  useEffect(() => {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem(TOKEN_KEY, "demo-token");
    } else {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  }, [user]);

  useEffect(() => {
    const sync = () => setUser(readStoredUser());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function signIn({ email }) {
    const safeEmail = typeof email === "string" && email.trim() ? email.trim() : "demo@webtestpro.dev";
    setUser({
      name: "User",
      email: safeEmail,
    });
  }

  function signOut() {
    setUser(null);
  }

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      signIn,
      signOut,
    }),
    [user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
