import { useId, useState, type ComponentProps } from 'react';
import { getGetInvoiceDirectoryQueryKey, useGetInvoiceDirectory, type DirectoryCustomer, type DirectoryItem } from '@workspace/api-client-react';
import { Input } from '@/components/ui/input';

type Suggestion = { label: string; detail: string; select: () => void };
type BaseProps = Omit<ComponentProps<typeof Input>, 'onChange' | 'onSelect'> & {
  value: string;
  onValueChange: (value: string) => void;
};

function SuggestionInput({ suggestions, onValueChange, ...props }: BaseProps & { suggestions: Suggestion[] }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = suggestions.filter(s => s.label.toLocaleLowerCase().includes(props.value.trim().toLocaleLowerCase())).slice(0, 8);
  const visible = open && matches.length > 0;
  const choose = (index: number) => {
    matches[index]?.select();
    setOpen(false);
    setActive(-1);
  };
  return (
    <div className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Input {...props} autoComplete="off" role="combobox" aria-autocomplete="list"
        aria-expanded={visible} aria-controls={visible ? listId : undefined}
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={e => { onValueChange(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={e => {
          if (e.key === 'Escape') { setOpen(false); return; }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault(); setOpen(true);
            setActive(i => e.key === 'ArrowDown' ? Math.min(i + 1, matches.length - 1) : Math.max(i - 1, 0));
          }
          if (e.key === 'Enter' && visible && active >= 0) { e.preventDefault(); choose(active); }
        }} />
      {visible && <div id={listId} role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
        {matches.map((s, index) => <button type="button" role="option" aria-selected={index === active}
          id={`${listId}-${index}`} key={s.label} onMouseDown={e => e.preventDefault()} onClick={() => choose(index)}
          className={`block w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-accent focus:bg-accent ${index === active ? 'bg-accent' : ''}`}>
          <span className="block font-medium">{s.label}</span>
          {s.detail && <span className="block text-xs text-muted-foreground">{s.detail}</span>}
        </button>)}
      </div>}
    </div>
  );
}

export function CustomerNameInput({ organization, onSelect, ...props }: BaseProps & {
  organization: string; onSelect: (customer: DirectoryCustomer) => void;
}) {
  const { data } = useGetInvoiceDirectory({ organization }, { query: { queryKey: getGetInvoiceDirectoryQueryKey({ organization }), enabled: !!organization, staleTime: 30_000 } });
  return <SuggestionInput {...props} suggestions={(data?.customers ?? []).map(c => ({
    label: c.name, detail: [c.address, c.pin].filter(Boolean).join(' · '), select: () => onSelect(c),
  }))} />;
}

export function ProductDescriptionInput({ organization, onSelect, ...props }: BaseProps & {
  organization: string; onSelect: (item: DirectoryItem) => void;
}) {
  const { data } = useGetInvoiceDirectory({ organization }, { query: { queryKey: getGetInvoiceDirectoryQueryKey({ organization }), enabled: !!organization, staleTime: 30_000 } });
  return <SuggestionInput {...props} suggestions={(data?.items ?? []).map(item => ({
    label: item.description, detail: `₹${item.rate.toLocaleString('en-IN')} / ${item.unit}${item.hsnSac ? ` · HSN/SAC ${item.hsnSac}` : ''}`,
    select: () => onSelect(item),
  }))} />;
}
