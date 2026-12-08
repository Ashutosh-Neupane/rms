import React, { forwardRef, useImperativeHandle, useMemo, useEffect, useState } from 'react';
import { defineCatalog } from '@json-render/core';
import type { Spec } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { defineRegistry, Renderer, JSONUIProvider, useStateBinding, createStateStore } from '@json-render/react';
import { z } from 'zod';
import { Input } from '@ury/ui';
import { SearchableSelect } from '../common/SearchableSelect';
import { DatePicker } from './DatePicker';
import { validateFieldValue } from '@ury/core';
import type { SetupPayload } from '../../services/setup';
import validationMessages from '../../data/validations.json';

export interface DynamicFormHandle {
  validate(): boolean;
  getValues(): Omit<SetupPayload, 'installation_type' | 'setup_ury_demo'>;
  setFieldValue(id: string, value: string): void;
}

interface DynamicFieldSchema {
  id: string;
  label: string;
  type: string;
  placeholder?: string;
  required?: boolean;
  colSpan?: number;
  description?: string;
  optionsKey?: string;
  validations?: string[];
}

interface DynamicFormSchema {
  fields?: DynamicFieldSchema[];
  company?: DynamicFieldSchema[];
  general?: DynamicFieldSchema[];
}

interface DynamicFormElement {
  type: string;
  props: Record<string, unknown>;
  children?: string[];
}

interface DynamicFormProps {
  schema: DynamicFormSchema;
  optionsMap: Record<string, { value: string; label: string }[]>;
  onFieldChange?: (fieldId: string, value: string) => void;
}

function getStateRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

const FormCallbackContext = React.createContext<{
  onFieldChange?: (fieldId: string, value: string) => void;
}>({});

// 1. Define the Catalog for our form components
const formCatalog = defineCatalog(schema, {
  components: {
    FormRoot: {
      props: z.object({}),
      description: "Form root container"
    },
    FormSection: {
      props: z.object({ label: z.string().optional() }),
      description: "Form section with a label"
    },
    FieldRenderer: {
      props: z.object({
        field: z.object({
          id: z.string(),
          label: z.string(),
          type: z.string(),
          placeholder: z.string().optional(),
          required: z.boolean().optional(),
          colSpan: z.number().optional(),
          description: z.string().optional(),
          optionsKey: z.string().optional(),
          validations: z.array(z.string()).optional(),
        }),
        value: z.unknown().optional(),
        error: z.string().optional(),
        options: z.array(z.object({ value: z.string(), label: z.string() })).optional()
      }),
      description: "Generic field renderer"
    }
  },
  actions: {},
});

// 2. Define the Component Registry
const { registry } = defineRegistry(formCatalog, {
  components: {
    FormRoot: ({ children }) => (
      <div className="w-full space-y-6">
        {children}
      </div>
    ),
    FormSection: ({ props, children }) => (
      <div className="w-full space-y-4">
        {props.label && (
          <h3 className="text-md font-semibold text-foreground">{props.label}</h3>
        )}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-6 gap-y-4 w-full">
          {children}
        </div>
      </div>
    ),
    FieldRenderer: ({ props, bindings }) => {
      const { onFieldChange } = React.useContext(FormCallbackContext);
      const bindingPath = bindings?.value;
      const [boundVal, setBoundVal] = useStateBinding<string>(bindingPath || '');
      const val = bindingPath
        ? (boundVal ?? '')
        : (typeof props.value === 'string' ? props.value : '');
      const field = props.field;

      const getColSpanClass = (field: DynamicFieldSchema) => {
        if (field.id === 'company_name') return 'col-span-12 md:col-span-7';
        if (field.id === 'company_abbr') return 'col-span-12 md:col-span-5';
        if (field.colSpan === 12) return 'col-span-12';
        return 'col-span-12 md:col-span-6';
      };

      const handleChange = (newVal: string) => {
        if (bindingPath) {
          setBoundVal(newVal);
        }
        onFieldChange?.(field.id, newVal);
      };

      return (
        <div className={getColSpanClass(field)}>
          <div className="space-y-1.5">
            <label htmlFor={field.id} className="text-sm font-medium text-gray-700">
              {field.label} {field.required && <span className="text-red-500">*</span>}
            </label>

            {field.type === 'text' || field.type === 'password' || field.type === 'email' ? (
              <Input
                id={field.id}
                type={field.type}
                value={val || ''}
                placeholder={field.placeholder}
                onChange={(e) => handleChange(e.target.value)}
                error={!!props.error}
              />
            ) : field.type === 'select' ? (
              <SearchableSelect
                id={field.id}
                value={val || ''}
                options={props.options || []}
                placeholder={`Select ${field.label}...`}
                error={!!props.error}
                onChange={(_fieldId, newVal) => handleChange(newVal)}
                strict={true}
              />
            ) : field.type === 'date' ? (
              <DatePicker
                id={field.id}
                value={val || ''}
                placeholder="dd-mm-yyyy"
                error={!!props.error}
                onChange={(_fieldId, newVal) => handleChange(newVal)}
              />
            ) : null}

            {props.error ? (
              <p className="text-xs text-red-500 pt-1">{props.error}</p>
            ) : field.description ? (
              <p className="text-xs text-gray-500 pt-1">{field.description}</p>
            ) : null}
          </div>
        </div>
      );
    }
  }
});

// Convert the setup form schema into the renderer's flat element tree.
function buildElementTree(oldSchema: DynamicFormSchema): Spec {
  const elements: Record<string, DynamicFormElement> = {};
  const sections: Array<{ label?: string; fields: DynamicFieldSchema[] }> = [];
  
  if (Array.isArray(oldSchema.fields) && oldSchema.fields.length > 0) {
    sections.push({ fields: oldSchema.fields });
  } else {
    if (oldSchema.company?.length) {
      sections.push({ label: 'Company Details', fields: oldSchema.company });
    }
    if (oldSchema.general?.length) {
      sections.push({ label: 'General Settings', fields: oldSchema.general });
    }
  }

  const rootChildren = sections.map((sec, i) => {
    const secId = `sec_${i}`;
    
    const secChildren = sec.fields.map((f) => {
      const fieldId = `field_${f.id}`;
      const fieldProps: Record<string, unknown> = {
        field: f,
        value: { "$bindState": `/${f.id}` },
        error: { "$state": `/errors/${f.id}` }
      };
      if (f.optionsKey) {
        fieldProps.options = { "$state": `/options/${f.optionsKey}` };
      }
      
      elements[fieldId] = {
        type: "FieldRenderer",
        props: fieldProps,
      };
      return fieldId;
    });

    elements[secId] = {
      type: "FormSection",
      props: { label: sec.label ?? null },
      children: secChildren
    };
    return secId;
  });

  elements["root"] = {
    type: "FormRoot",
    props: {},
    children: rootChildren
  };

  return {
    root: "root",
    elements
  };
}

export const DynamicForm = forwardRef<DynamicFormHandle, DynamicFormProps>(
  ({ schema: rawSchema, optionsMap, onFieldChange }, ref) => {
    
    // Manage state internally
    const [store] = useState(() => createStateStore({
      options: optionsMap,
      errors: {}
    }));

    // Keep options updated when they arrive from props
    useEffect(() => {
      Object.entries(optionsMap).forEach(([key, val]) => {
        store.set(`/options/${key}`, val);
      });
    }, [optionsMap, store]);

    const spec = useMemo(() => buildElementTree(rawSchema), [rawSchema]);
    
    useImperativeHandle(ref, () => ({
      validate: () => {
        let isValid = true;
        const newErrors: Record<string, string> = {};
        const values = getStateRecord(store.get("/"));

        const allFields = Array.isArray(rawSchema.fields) ? rawSchema.fields : [...(rawSchema.company || []), ...(rawSchema.general || [])];
        
        allFields.forEach((field) => {
          if (field.validations) {
            const value = values[field.id];
            const { valid, message } = validateFieldValue(
              typeof value === 'string' ? value : String(value ?? ''),
              field.validations,
              validationMessages
            );
            if (!valid) {
              isValid = false;
              newErrors[field.id] = message;
            }
          }
        });

        store.set("/errors", newErrors);
        return isValid;
      },
      getValues: () => {
        const values = getStateRecord(store.get("/"));
        const value = (key: string) => {
          const fieldValue = values[key];
          return typeof fieldValue === 'string' ? fieldValue : '';
        };
        return {
          language: value('language'),
          country: value('country'),
          timezone: value('timezone'),
          currency: value('currency'),
          company_name: value('company_name'),
          company_abbr: value('company_abbr'),
          chart_of_accounts: value('chart_of_accounts'),
          fy_start_date: value('fy_start_date'),
        };
      },
      setFieldValue: (id: string, value: string) => {
        store.set(`/${id}`, value);
        store.set(`/errors/${id}`, '');
      }
    }), [rawSchema, store]);

    const formCallbacks = useMemo(() => ({ onFieldChange }), [onFieldChange]);

    return (
      <FormCallbackContext.Provider value={formCallbacks}>
        <JSONUIProvider store={store} registry={registry}>
          <div className="space-y-6">
            <Renderer spec={spec} registry={registry} />
          </div>
        </JSONUIProvider>
      </FormCallbackContext.Provider>
    );
  }
);

DynamicForm.displayName = 'DynamicForm';
