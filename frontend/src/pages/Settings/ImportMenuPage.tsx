import React, { useRef, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import { Button, Card, Input, showToast } from '@trevo/ui';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useWorkingBranch } from '../../context/BranchContext';
import { parseDishSheet, type SheetDish } from '../../utils/csvParser';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_menu_import';

interface Line {
  line: number;
  name: string;
  course: string;
  price: number | null;
  food_type: string;
  kitchen: number;
  action: 'new' | 'update' | 'refused';
  problem: string;
}
interface Result {
  rows: Line[];
  new: number;
  update: number;
  refused: number;
}

const post = async <T,>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.post(`${API}.${method}`, args)) as { message: T }).message;

const WORD = { new: 'New dish', update: 'Update', refused: 'Not imported' } as const;
const TONE = { new: 'bg-green-50 text-green-700', update: 'bg-blue-50 text-blue-700', refused: 'bg-red-50 text-red-700' } as const;

export const ImportMenuPage: React.FC = () => {
  const { branch, ready } = useWorkingBranch();
  const file = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<SheetDish[]>([]);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Result | null>(null);

  const reset = () => {
    setSheet([]);
    setResult(null);
    setDone(null);
    setFileName('');
    if (file.current) file.current.value = '';
  };

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f || !ready) return;
    setDone(null);
    setResult(null);
    setFileName(f.name);
    const parsed = parseDishSheet(await f.text());
    if (parsed.missing.length) {
      setSheet([]);
      showToast.error(`The first row needs a "${parsed.missing.join('" and a "')}" column. Download the example file to see the layout.`);
      return;
    }
    if (!parsed.rows.length) {
      setSheet([]);
      showToast.error('The file has no dishes.');
      return;
    }
    setSheet(parsed.rows);
    setBusy(true);
    try {
      setResult(await post<Result>('check_import', { rows: JSON.stringify(parsed.rows), branch }));
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not check the file'));
      setSheet([]);
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    setBusy(true);
    try {
      const r = await post<Result>('import_menu', { rows: JSON.stringify(sheet), branch });
      setDone(r);
      setResult(null);
      setSheet([]);
      showToast.success(`${r.new} added, ${r.update} updated`);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not import the menu'));
    } finally {
      setBusy(false);
    }
  }

  const shown = result ?? done;
  const good = result ? result.new + result.update : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsHeader title="Import menu" subtitle="Add or update many dishes from a spreadsheet (CSV file)." />
      <Card className="space-y-4 p-5">
        <p className="text-sm text-gray-700">
          One row per dish with the columns <b>Dish</b>, <b>Course</b>, <b>Price</b> and <b>Food type</b> (Veg, Non-Veg or Egg, may be empty). Add a <b>Kitchen</b> column with <b>No</b> for cakes, bottles and anything served from the counter (empty means it goes to the kitchen). Export your
          spreadsheet as CSV. Nothing changes until you check the list below and press Import. A dish that already exists gets its new price instead of a copy.
        </p>
        <div className="flex flex-wrap gap-3">
          <Input ref={file} id="menu-file" type="file" accept=".csv,text/csv" className="sr-only !h-px !w-px" disabled={!ready} onChange={(e) => void pick(e)} aria-label="Menu file" />
          <Button type="button" onClick={() => file.current?.click()} disabled={busy || !ready} className="gap-2">
            <Upload className="h-4 w-4" /> Choose CSV file
          </Button>
          <a
            href="/assets/trevo/files/dish_import_template.csv"
            download
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-white px-4 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            <Download className="h-4 w-4" /> Example file
          </a>
          {fileName && (
            <span className="inline-flex items-center gap-2 text-sm text-gray-600">
              <FileSpreadsheet className="h-4 w-4" /> {fileName}
            </span>
          )}
        </div>
      </Card>

      {shown && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-semibold text-gray-900" role="status">
              {done ? 'Done: ' : 'Checked: '}
              {shown.new} new, {shown.update} to update, {shown.refused} not imported
            </p>
            {result && (
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={reset} disabled={busy}>
                  Cancel
                </Button>
                <Button type="button" onClick={() => void run()} disabled={busy || good === 0}>
                  {good === 0 ? 'Nothing to import' : `Import ${good} dish${good === 1 ? '' : 'es'}`}
                </Button>
              </div>
            )}
            {done && (
              <Button type="button" variant="outline" onClick={reset}>
                Import another file
              </Button>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="bg-gray-50 text-[13px] font-semibold text-gray-600">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Dish</th>
                  <th className="px-3 py-2">Course</th>
                  <th className="px-3 py-2 text-right">Price</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Goes to</th>
                  <th className="px-3 py-2">What happens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="px-3 py-2 text-gray-500">{r.line + 1}</td>
                    <td className="px-3 py-2 font-medium text-gray-900">{r.name || '(empty)'}</td>
                    <td className="px-3 py-2">{r.course}</td>
                    <td className="px-3 py-2 text-right">{r.price ?? ''}</td>
                    <td className="px-3 py-2">{r.food_type}</td>
                    <td className="px-3 py-2">{r.kitchen ? 'Kitchen' : 'Counter'}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[r.action]}`}>{done && r.action !== 'refused' ? (r.action === 'new' ? 'Added' : 'Updated') : WORD[r.action]}</span>
                      {r.problem && <span className="ml-2 text-red-700">{r.problem}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

export default ImportMenuPage;
