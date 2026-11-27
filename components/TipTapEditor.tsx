'use client';

import React, { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { 
  Bold, 
  Italic, 
  Strikethrough, 
  Heading1, 
  Heading2, 
  List, 
  ListOrdered, 
  Quote, 
  Undo, 
  Redo 
} from 'lucide-react';

interface TipTapEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  editable?: boolean;
}

export default function TipTapEditor({
  content,
  onChange,
  placeholder = 'Tulis catatan atau instruksi spesifikasi produksi...',
  editable = true,
}: TipTapEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit],
    // Placeholder TIDAK dimasukkan sebagai konten (sebelumnya ikut tersimpan ke database)
    content: content || '',
    editable,
    // Wajib di Next.js App Router (SSR) untuk mencegah hydration mismatch TipTap v3
    immediatelyRender: false,
    // Toolbar (isActive) & placeholder perlu re-render saat seleksi/isi berubah
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => {
      // Dokumen kosong disimpan sebagai string kosong, bukan "<p></p>"
      onChange(editor.isEmpty ? '' : editor.getHTML());
    },
  });

  // Sinkronkan konten dari luar (mis. tombol "Sisipkan Template SOP" / data selesai dimuat) ke instance editor
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const current = editor.isEmpty ? '' : editor.getHTML();
    if ((content || '') !== current) {
      editor.commands.setContent(content || '', { emitUpdate: false });
    }
  }, [content, editor]);

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(editable);
  }, [editable, editor]);

  if (!editor) {
    return <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-500 dark:text-slate-400">Memuat editor catatan...</div>;
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition">
      {/* Editor Toolbar */}
      {editable && (
        <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('bold') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300 font-bold' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Tebal"
            aria-label="Tebal"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('italic') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Miring"
            aria-label="Miring"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('strike') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Coret"
            aria-label="Coret"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-300 mx-1" />

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition text-xs font-bold ${
              editor.isActive('heading', { level: 1 }) ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Judul Besar"
            aria-label="Judul Besar"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition text-xs font-bold ${
              editor.isActive('heading', { level: 2 }) ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Sub Judul"
            aria-label="Sub Judul"
          >
            <Heading2 className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-300 mx-1" />

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('bulletList') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Daftar Bullet"
            aria-label="Daftar Bullet"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('orderedList') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Daftar Angka"
            aria-label="Daftar Angka"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={`p-2.5 sm:p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 transition ${
              editor.isActive('blockquote') ? 'bg-slate-200 dark:bg-slate-700 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Kutipan"
            aria-label="Kutipan"
          >
            <Quote className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-300 mx-1" />

          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className="p-2.5 sm:p-1.5 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-700 disabled:opacity-40 transition"
            title="Undo"
            aria-label="Undo"
          >
            <Undo className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className="p-2.5 sm:p-1.5 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-700 disabled:opacity-40 transition"
            title="Redo"
            aria-label="Redo"
          >
            <Redo className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Editable Area */}
      <div className="relative p-4 text-sm text-slate-800 dark:text-slate-100 leading-relaxed min-h-[220px]">
        {editor.isEmpty && placeholder && (
          <p className="pointer-events-none absolute left-4 top-4 text-slate-400 dark:text-slate-500 select-none">{placeholder}</p>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

