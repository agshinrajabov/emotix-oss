'use client';

import React, { useState, useCallback } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';

interface SectionEditorProps {
  content: string;
  onSave: (html: string) => void;
  onCancel: () => void;
}

export function SectionEditor({ content, onSave, onCancel }: SectionEditorProps) {
  const [isDirty, setIsDirty] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Start writing...',
      }),
    ],
    content,
    onUpdate: () => {
      setIsDirty(true);
    },
  });

  const handleSave = useCallback(() => {
    if (editor) {
      onSave(editor.getHTML());
      setIsDirty(false);
    }
  }, [editor, onSave]);

  const handleCancel = useCallback(() => {
    if (isDirty) {
      const confirmed = window.confirm('You have unsaved changes. Discard them?');
      if (!confirmed) return;
    }
    onCancel();
  }, [isDirty, onCancel]);

  if (!editor) return null;

  return (
    <div style={{ border: '1px solid #6172f3', borderRadius: '8px', overflow: 'hidden' }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex', gap: '4px', padding: '8px 12px',
        borderBottom: '1px solid #e7e7e9', background: '#f8f9fa',
      }}>
        <button
          onClick={() => editor.chain().focus().toggleBold().run()}
          style={{
            padding: '4px 8px', fontSize: '13px', fontWeight: 600,
            background: editor.isActive('bold') ? '#6172f3' : 'transparent',
            color: editor.isActive('bold') ? '#ffffff' : '#636466',
            border: '1px solid #e7e7e9', borderRadius: '4px', cursor: 'pointer',
          }}
        >
          B
        </button>
        <button
          onClick={() => editor.chain().focus().toggleItalic().run()}
          style={{
            padding: '4px 8px', fontSize: '13px', fontStyle: 'italic',
            background: editor.isActive('italic') ? '#6172f3' : 'transparent',
            color: editor.isActive('italic') ? '#ffffff' : '#636466',
            border: '1px solid #e7e7e9', borderRadius: '4px', cursor: 'pointer',
          }}
        >
          I
        </button>
        <button
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          style={{
            padding: '4px 8px', fontSize: '13px', fontWeight: 600,
            background: editor.isActive('heading', { level: 3 }) ? '#6172f3' : 'transparent',
            color: editor.isActive('heading', { level: 3 }) ? '#ffffff' : '#636466',
            border: '1px solid #e7e7e9', borderRadius: '4px', cursor: 'pointer',
          }}
        >
          H3
        </button>
        <button
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          style={{
            padding: '4px 8px', fontSize: '13px',
            background: editor.isActive('bulletList') ? '#6172f3' : 'transparent',
            color: editor.isActive('bulletList') ? '#ffffff' : '#636466',
            border: '1px solid #e7e7e9', borderRadius: '4px', cursor: 'pointer',
          }}
        >
          List
        </button>
      </div>

      {/* Editor */}
      <div style={{ padding: '16px', minHeight: '120px' }}>
        <EditorContent editor={editor} />
      </div>

      {/* Actions */}
      <div style={{
        display: 'flex', justifyContent: 'flex-end', gap: '8px',
        padding: '8px 12px', borderTop: '1px solid #e7e7e9', background: '#f8f9fa',
      }}>
        <button
          onClick={handleCancel}
          style={{
            padding: '6px 14px', fontSize: '13px', fontWeight: 500,
            background: 'transparent', color: '#636466',
            border: '1px solid #e7e7e9', borderRadius: '6px', cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={!isDirty}
          style={{
            padding: '6px 14px', fontSize: '13px', fontWeight: 600,
            background: isDirty ? '#6172f3' : '#D1D5DB',
            color: '#ffffff', border: 'none', borderRadius: '6px',
            cursor: isDirty ? 'pointer' : 'not-allowed',
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}
