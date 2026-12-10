import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, Dialog, DialogContent, DialogTitle } from '@trevo/ui';
import { useAuth } from '../../store/useAuth';
import { useBranchContext } from '../../context/BranchContext';
import { useReportAccess } from '../../store/useReportAccess';
import { reportsFor } from '../../pages/Reports/reportsRegistry';
import { NAV_GROUPS, SETTINGS_PAGES } from './nav';

/** ⌘K / Ctrl+K page search for the whole dashboard. */
export const CommandPalette: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({ open, onOpenChange }) => {
  const navigate = useNavigate();
  const { isManager } = useAuth();
  const { isMultiBranch } = useBranchContext();
  const reports = reportsFor(useReportAccess());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const groups = useMemo(() => {
    const pages = NAV_GROUPS.flatMap((g) => g.items).filter((i) => !i.managerOnly || isManager);
    const settings = SETTINGS_PAGES.filter((i) => isMultiBranch || !i.multiBranchOnly);
    return [
      { heading: 'Pages', items: pages.map((i) => ({ label: i.label, to: i.path, icon: i.icon })) },
      { heading: 'Settings', items: settings.map((i) => ({ label: i.label, to: i.path, icon: i.icon })) },
      { heading: 'Reports', items: reports.map((r) => ({ label: r.label, to: `/reports/${r.path}`, icon: r.icon })) },
    ];
  }, [isManager, isMultiBranch, reports]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} className="items-start pt-[12vh]">
      <DialogContent size="lg" className="overflow-hidden p-0" showCloseButton={false}>
        <DialogTitle className="sr-only">Search pages</DialogTitle>
        <Command>
          <CommandInput placeholder="Search pages and reports…" autoFocus />
          <CommandList>
            <CommandEmpty>No page matches.</CommandEmpty>
            {groups.map((g) =>
              g.items.length ? (
                <CommandGroup key={g.heading} heading={g.heading}>
                  {g.items.map((i) => (
                    <CommandItem key={i.to} value={`${g.heading} ${i.label}`} onSelect={() => go(i.to)}>
                      <i.icon className="h-4 w-4 text-muted-foreground" />
                      {i.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
};
