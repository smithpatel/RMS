import { CheckCircle2, ChevronRight, LoaderCircle, Plus, Search } from 'lucide-react';
import './BusyIndicator.css';

export function BusyIndicator({ label }: { label: string }) {
  return <span className="busy-indicator" role="status"><LoaderCircle className="busy-indicator-icon" size={16} aria-hidden="true" /><span>{label}</span></span>;
}

export function ScreenHeading({ eyebrow, title, description, action, onAction, busyLabel }: { eyebrow: string; title: string; description: string; action: string; onAction?: () => void; busyLabel?: string }) {
  return <div className="page-heading screen-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="lede">{description}</p></div><button className="primary-button" title={action} onClick={onAction} disabled={Boolean(busyLabel)}>{busyLabel ? <BusyIndicator label={busyLabel} /> : <><Plus size={17} /> {action}</>}</button></div>;
}

export function Toolbar({ placeholder, filter = 'All statuses', filterOptions, filterValue, onFilterChange, value, onChange }: { placeholder: string; filter?: string; filterOptions?: Array<{ value: string; label: string }>; filterValue?: string; onFilterChange?: (value: string) => void; value?: string; onChange?: (value: string) => void }) {
  return <div className="screen-toolbar"><label className="search-box"><Search size={17} /><input placeholder={placeholder} aria-label={placeholder} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} /></label>{filterOptions && onFilterChange ? <label className="filter-select"><span className="sr-only">Filter candidates by stage</span><select aria-label="Filter candidates by stage" value={filterValue ?? ''} onChange={(event) => onFilterChange(event.target.value)}>{filterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronRight size={14} /></label> : <button className="filter-button" title={filter}>{filter}<ChevronRight size={14} /></button>}</div>;
}

export function Metric({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: string }) { return <div className={`metric-card ${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>; }
export function Progress({ label, value, width }: { label: string; value: string; width: string }) { return <div className="progress-item"><div><span>{label}</span><strong>{value}</strong></div><span className="progress-track"><span style={{ width }} /></span></div>; }
export function Activity({ name, action, role, time, color }: { name: string; action: string; role: string; time: string; color: string }) { return <div className="activity-row"><span className={`activity-avatar ${color}`}>{name.split(' ').map((part) => part[0]).join('')}</span><div><p><strong>{name}</strong> {action}</p><small>{role} <i /> {time}</small></div></div>; }
export function SavedNote({ children }: { children: string }) { return <span className="saved-note"><CheckCircle2 size={15} /> {children}</span>; }
