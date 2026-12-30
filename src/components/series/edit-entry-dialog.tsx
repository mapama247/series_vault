"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLibrary } from "@/components/providers/library-provider";
import { PRIORITY_LABELS, SERIES_STATUSES, STATUS_LABELS, type LibraryEntry, type Priority, type SeriesStatus } from "@/lib/types";

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
const fromDateInput = (v: string, prev: string | null) => {
  if (!v) return null;
  if (prev && prev.slice(0, 10) === v) return prev;
  return new Date(`${v}T12:00:00`).toISOString();
};

export function EditEntryDialog({ entry, open, onOpenChange }: { entry: LibraryEntry; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { updateEntry, setStatus, removeEntry } = useLibrary();
  const [form, setForm] = useState(entry);
  useEffect(() => {
    if (open) setForm(entry);
  }, [open, entry]);

  const set = <K extends keyof LibraryEntry>(k: K, v: LibraryEntry[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    updateEntry(entry.tmdbId, {
      priority: form.priority,
      notes: form.notes,
      dateStarted: form.dateStarted,
      dateCompleted: form.dateCompleted,
    });
    // Status goes through setStatus so "Completed" also marks every episode watched.
    if (form.status !== entry.status) setStatus(entry.tmdbId, form.status);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit entry</DialogTitle>
          <DialogDescription>{entry.series.title}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as SeriesStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERIES_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Priority</Label>
              <Select value={String(form.priority)} onValueChange={(v) => set("priority", Number(v) as Priority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_LABELS.map((p, i) => (
                    <SelectItem key={p} value={String(i)}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notes">Private notes</Label>
            <Textarea id="notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Recommended by…, where to watch, reminders" className="min-h-[80px]" maxLength={5000} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="started">Started</Label>
              <Input id="started" type="date" value={toDateInput(form.dateStarted)} onChange={(e) => set("dateStarted", fromDateInput(e.target.value, entry.dateStarted))} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="completed">Completed</Label>
              <Input id="completed" type="date" value={toDateInput(form.dateCompleted)} onChange={(e) => set("dateCompleted", fromDateInput(e.target.value, entry.dateCompleted))} />
            </div>
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => {
                if (confirm(`Remove ${entry.series.title} and its viewing history from your library?`)) {
                  removeEntry(entry.tmdbId);
                  onOpenChange(false);
                }
              }}
            >
              Remove from library
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">Save changes</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
