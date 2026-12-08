import { call } from '@ury/core';
import type { FrappeResponse } from '@ury/core';
import type { ConfigureSubmission } from '../context/ConfigureContext';

export interface SetupOption {
  label?: string;
  name?: string;
  symbol?: string;
  value?: string;
}

export type SetupOptionValue = string | SetupOption;

export interface SetupDefaults {
  languages: SetupOptionValue[] | {
    default_language?: string;
    languages: SetupOptionValue[];
  };
  detected_country: string;
  countries: SetupOptionValue[];
  currencies: SetupOptionValue[];
  timezones: SetupOptionValue[];
}

export interface CountryDefaults {
  currency: string;
  timezone: string;
  charts_of_accounts: SetupOptionValue[];
}

export interface SetupPayload {
  language: string;
  country: string;
  timezone: string;
  currency: string;
  company_name: string;
  company_abbr: string;
  chart_of_accounts?: string;
  fy_start_date: string;
  installation_type: 'minimal' | 'advanced';
  setup_ury_demo: boolean;
}

export interface SetupProgressStep {
  status: string;
  app: string;
}

export const setupService = {
  async getDefaults(): Promise<SetupDefaults> {
    const res = await call<FrappeResponse<SetupDefaults>>('ury.ury.api.minimal.setup_organization.get_setup_defaults');
    return res.message;
  },
  async getCountryDefaults(country: string): Promise<CountryDefaults> {
    const res = await call<FrappeResponse<CountryDefaults>>('ury.ury.api.minimal.setup_organization.get_country_defaults', { country });
    return res.message;
  },
  async getProgressSteps(setupUryDemo: boolean): Promise<SetupProgressStep[]> {
    const res = await call<FrappeResponse<SetupProgressStep[]>>('ury.ury.api.minimal.setup_organization.get_setup_progress_steps', {
      setup_ury_demo: setupUryDemo ? 1 : 0,
    });
    const steps = res.message;
    return Array.isArray(steps) ? steps : [];
  },
  async submitSetup(payload: SetupPayload): Promise<{ status?: string } | void> {
    const res = await call<FrappeResponse<{ status?: string }>>('ury.ury.api.minimal.setup_organization.complete_wizard_setup', payload);
    return res.message;
  },
  async submitConfigureData(data: ConfigureSubmission): Promise<unknown> {
    const res = await call<FrappeResponse<unknown>>('ury.ury.api.minimal.business_setup.submit_configure_data', { data });
    return res.message;
  }
};
