export default function DateRangeFields({ value, onChange }) {
  return (
    <>
      <label className="text-sm font-medium text-slate-700">
        Du
        <input type="date" value={value.start_date} max={value.end_date || undefined}
          onChange={(event) => onChange({ ...value, start_date: event.target.value })}
          className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2" />
      </label>
      <label className="text-sm font-medium text-slate-700">
        Au
        <input type="date" value={value.end_date} min={value.start_date || undefined}
          onChange={(event) => onChange({ ...value, end_date: event.target.value })}
          className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2" />
      </label>
    </>
  );
}
