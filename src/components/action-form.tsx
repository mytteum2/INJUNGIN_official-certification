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
function PasswordInput({ field }: { field: Field }) {
    const [visible, setVisible] = useState(false);
    return <span className="password-field">
        <input name={field.name} type={visible ? 'text' : 'password'} required={field.required !== false} minLength={field.minLength} maxLength={field.maxLength} autoComplete={field.autoComplete} />
        <button className="password-toggle" type="button" aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'} aria-pressed={visible} onClick={() => setVisible(v => !v)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {visible
                    ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.3 4.5 9 7-.3 1.1-1 2.2-2 3.2" /><path d="M6.2 6.2C4.4 7.4 3.3 9.3 3 12c.4 1.4 1.3 2.8 2.7 4" /></>
                    : <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
            </svg>
        </button>
    </span>;
}
export function ActionForm({ endpoint, fields, hidden = {}, label = '저장', redirect, confirmMessage, resetOnSuccess }: {
    endpoint: string;
    fields: Field[];
    hidden?: Record<string, string | number | boolean>;
    label?: string;
    redirect?: string;
    confirmMessage?: string;
    resetOnSuccess?: boolean;
}) {
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const router = useRouter();
    return <form className="action-form" onSubmit={async (e) => {
            e.preventDefault();
            if (confirmMessage && !window.confirm(confirmMessage))
                return;
            const form = e.currentTarget;
            setBusy(true);
            setMessage('');
            const fd = new FormData(form);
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
                if (resetOnSuccess)
                    form.reset();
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
 {fields.map(field => <label key={field.name}>{field.label}{field.type === 'password' ? <PasswordInput field={field} /> : field.options ? <select name={field.name} defaultValue={String(field.value ?? '')}>{field.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select> : field.type === 'textarea' ? <textarea name={field.name} defaultValue={field.value} required={field.required !== false} /> : <input name={field.name} type={field.type ?? 'text'} defaultValue={field.type === 'checkbox' ? undefined : field.value} defaultChecked={field.type === 'checkbox' ? Boolean(field.value) : undefined} required={field.type !== 'checkbox' && field.required !== false} minLength={field.minLength} maxLength={field.maxLength} autoComplete={field.autoComplete} step={field.type === 'number' ? field.step ?? 1 : undefined} />}</label>)}
 <button disabled={busy}>{busy ? '처리 중…' : label}</button><p role="status">{message}</p></form>;
}
