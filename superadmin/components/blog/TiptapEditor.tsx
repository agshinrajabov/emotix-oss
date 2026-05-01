'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { FileHandler } from '@tiptap/extension-file-handler';
import { useEffect, useCallback } from 'react';
import { blogApi } from '@/lib/api/blog';
import { marked } from 'marked';

interface Props {
  content: string;
  onChange: (html: string) => void;
  onImageUpload?: (url: string) => void;
}

// Detect if plain text looks like markdown
function looksLikeMarkdown(text: string): boolean {
  return /^#{1,6}\s|\*\*[^*]+\*\*|__[^_]+__|^\s*[-*+]\s|^\s*\d+\.\s|^>\s|^```[\s\S]*```|`[^`]+`|\[.+\]\(.+\)|^\|.+\|/m.test(text);
}

export function TiptapEditor({ content, onChange, onImageUpload }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Image.configure({ inline: false, allowBase64: false }),
      FileHandler.configure({
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        onDrop: async (currentEditor, files, _pos) => {
          for (const file of files) {
            try {
              const { url } = await blogApi.uploadImage(file);
              const alt = window.prompt('Enter alt text for this image:', file.name.replace(/\.[^.]+$/, '')) || '';
              currentEditor.chain().focus().setImage({ src: url, alt }).run();
              onImageUpload?.(url);
            } catch {
              console.error('Image upload failed');
            }
          }
        },
        onPaste: async (currentEditor, files) => {
          for (const file of files) {
            try {
              const { url } = await blogApi.uploadImage(file);
              const alt = window.prompt('Enter alt text for this image:', '') || '';
              currentEditor.chain().focus().setImage({ src: url, alt }).run();
              onImageUpload?.(url);
            } catch {
              console.error('Image upload failed');
            }
          }
        },
      }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      if (!editor) return;

      const plainText = e.clipboardData.getData('text/plain');
      const richHtml = e.clipboardData.getData('text/html');

      // Only intercept when pasting plain markdown (no rich HTML already present)
      if (plainText && looksLikeMarkdown(plainText) && !richHtml) {
        e.preventDefault();
        marked.setOptions({ gfm: true, breaks: true });
        const html = await marked.parse(plainText);
        editor.chain().focus().insertContent(html).run();
      }
    },
    [editor]
  );

  if (!editor) return null;

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap gap-1 p-2 border-b border-gray-200 bg-gray-50">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('heading', { level: 2 }) ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('heading', { level: 3 }) ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('heading', { level: 4 }) ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          H4
        </button>
        <div className="w-px bg-gray-200 mx-1" />
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`px-2 py-1 text-sm font-bold rounded ${editor.isActive('bold') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          B
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`px-2 py-1 text-sm italic rounded ${editor.isActive('italic') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          I
        </button>
        <div className="w-px bg-gray-200 mx-1" />
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('blockquote') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          &ldquo;
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('bulletList') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          &bull; List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('orderedList') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          1. List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCode().run()}
          className={`px-2 py-1 text-sm rounded font-mono ${editor.isActive('code') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          {'</>'}
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={`px-2 py-1 text-sm rounded ${editor.isActive('codeBlock') ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 hover:bg-gray-100'}`}
        >
          Code Block
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          className="px-2 py-1 text-sm rounded bg-white border border-gray-200 hover:bg-gray-100"
        >
          HR
        </button>
        <div className="ml-auto flex items-center">
          <span className="text-xs text-gray-400 italic px-2">Paste markdown to auto-format</span>
        </div>
      </div>

      {/* Editor area — onPaste intercepts markdown before Tiptap/ProseMirror handles it */}
      <EditorContent
        editor={editor}
        onPaste={handlePaste}
        className="p-4 min-h-[400px] [&_.ProseMirror]:outline-none [&_.ProseMirror]:min-h-[400px] [&_.ProseMirror]:prose [&_.ProseMirror]:prose-sm [&_.ProseMirror]:max-w-none"
      />
    </div>
  );
}
