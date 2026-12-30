"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  useCreateModuleMutation,
  useUpdateModuleMutation,
} from "@/store/api/baseApi";
import type { CourseModuleItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface ModuleFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  nextOrderIndex: number;
  editingModule?: CourseModuleItem | null;
}

export function ModuleFormModal({
  open,
  onOpenChange,
  courseId,
  nextOrderIndex,
  editingModule = null,
}: ModuleFormModalProps) {
  const [createModule, { isLoading: isCreating }] = useCreateModuleMutation();
  const [updateModule, { isLoading: isUpdating }] = useUpdateModuleMutation();
  const saving = isCreating || isUpdating;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [orderIndex, setOrderIndex] = useState("1");

  useEffect(() => {
    if (!open) return;
    if (editingModule) {
      setTitle(editingModule.title);
      setDescription(editingModule.description || "");
      setOrderIndex(String(editingModule.order_index || 1));
    } else {
      setTitle("");
      setDescription("");
      setOrderIndex(String(nextOrderIndex));
    }
  }, [open, editingModule, nextOrderIndex]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      notify.warning("Judul modul minimal 3 karakter.");
      return;
    }
    const order = Math.max(1, Number(orderIndex) || 1);
    try {
      if (editingModule) {
        await updateModule({
          id: editingModule.id,
          body: {
            title: title.trim(),
            description: description.trim(),
            order_index: order,
          },
        }).unwrap();
        notify.success("Modul berhasil diperbarui!");
      } else {
        await createModule({
          courseId,
          title: title.trim(),
          description: description.trim(),
          order_index: order,
        }).unwrap();
        notify.success("Modul baru berhasil ditambahkan!");
      }
      onOpenChange(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan modul. Silakan coba lagi."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editingModule ? "Edit Modul" : "Tambah Modul Baru"}</DialogTitle>
          <DialogDescription>
            Atur judul, deskripsi singkat, dan urutan tampil modul dalam kurikulum course.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Judul Modul *</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Bagian 1 — Dasar Desain Produk"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Urutan Modul</label>
            <Input
              type="number"
              min={1}
              value={orderIndex}
              onChange={(e) => setOrderIndex(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Deskripsi Singkat (opsional)</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan topik yang dibahas pada modul ini..."
              className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="cta" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingModule ? "Simpan Perubahan" : "Simpan Modul"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
