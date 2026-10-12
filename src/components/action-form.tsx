"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export type Field = {
    name: string;
    label: string;
    type?: string;
    value?: string | number;
    options?: {
        value: string;
        label: string;
    }[];
    required?: boolean;
    minLength?: number;
    maxLength?: number;
    autoComplete?: string;
    step?: number | string;
};
export function ActionForm({ endpoint, fields, hidden = {}, label = '저장', redirect }: {
    endpoint: string;
    fields: Field[];
    hidden?: Record<string, string | number | boolean>;
    label?: string;
    redirect?: string;
}) {
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const router = useRouter();
    return <form className="action-form" onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMessage('');
            const fd = new FormData(e.currentTarget);
            const data: Record<string, unknown> = { ...hidden };
            for (const field of fields) {
                const value = fd.get(field.name);
                data[field.name] = field.type === 'number'
                    ? value === '' && field.required === false ? null : Number(value)
                    : field.type === 'checkbox' ? value === 'on' : value;
            }
            try {
                const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
                const result = await response.json();
                if (!response.ok)
                    throw new Error(result.error);
                setMessage(typeof result.message === 'string' ? result.message : '저장했습니다.');
                if (redirect)
                    router.push(redirect);
                router.refresh();
            }
            catch (error) {
                setMessage(error instanceof Error ? error.message : '다시 시도해 주세요.');
            }
            finally {
                setBusy(false);
            }
        }}>
 {fields.map(field => <label key={field.name}>{field.label}{field.options ? <select name={field.name} defaultValue={String(field.value ?? '')}>{field.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select> : field.type === 'textarea' ? <textarea name={field.name} defaultValue={field.value} required={field.required !== false} /> : <input name={field.name} type={field.type ?? 'text'} defaultValue={field.type === 'checkbox' ? undefined : field.value} defaultChecked={field.type === 'checkbox' ? Boolean(field.value) : undefined} required={field.type !== 'checkbox' && field.required !== false} minLength={field.minLength} maxLength={field.maxLength} autoComplete={field.autoComplete} step={field.type === 'number' ? field.step ?? 1 : undefined} />}</label>)}
 <button disabled={busy}>{busy ? '처리 중…' : label}</button><p role="status">{message}</p></form>;
}
