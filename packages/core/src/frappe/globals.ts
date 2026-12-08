export interface FrappeBootUser {
  full_name?: string;
  roles?: string[];
}

export interface FrappeUserInfo {
  fullname?: string;
}

export interface FrappeBoot {
  currency_symbols?: Record<string, string>;
  lang?: string;
  sitename?: string;
  socketio_port?: number;
  sysdefaults?: {
    currency?: string;
  };
  user?: FrappeBootUser;
  user_info?: Record<string, FrappeUserInfo | undefined>;
  user_roles?: string[];
  versions?: Record<string, string>;
}

export interface FrappeGlobal {
  boot?: FrappeBoot;
  session?: {
    user?: string;
  };
}

declare global {
  interface Window {
    csrf_token?: string;
    dev_server?: boolean;
    frappe?: FrappeGlobal;
  }
}
