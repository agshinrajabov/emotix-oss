'use client';

import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useRef } from 'react';
import { blogApi } from '@/lib/api/blog';
import { toast } from 'sonner';

interface Props {
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  postTitle: string;
  postExcerpt?: string;
  coverImageUrl?: string;
  onFieldChange: (field: string, value: string) => void;
}

export function SocialPreviewPanel({
  ogTitle,
  ogDescription,
  ogImageUrl,
  postTitle,
  postExcerpt,
  coverImageUrl,
  onFieldChange,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const displayTitle = ogTitle || postTitle || 'Post title';
  const displayDesc = ogDescription || postExcerpt || 'Post description';
  const displayImage = ogImageUrl || coverImageUrl;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { url } = await blogApi.uploadImage(file);
      onFieldChange('ogImageUrl', url);
      toast.success('OG image uploaded');
    } catch {
      toast.error('Image upload failed');
    }
  };

  return (
    <div className="space-y-6">
      <h3 className="font-semibold text-gray-900">Social Preview</h3>

      <div>
        <Label htmlFor="ogTitle">
          OG Title <span className="text-gray-400 font-normal">({ogTitle.length}/70)</span>
        </Label>
        <Input
          id="ogTitle"
          value={ogTitle}
          onChange={e => onFieldChange('ogTitle', e.target.value)}
          placeholder={postTitle || 'Same as post title'}
          maxLength={70}
          className="mt-1"
        />
        <p className="text-xs text-gray-400 mt-1">Leave blank to use the post title.</p>
      </div>

      <div>
        <Label htmlFor="ogDescription">
          OG Description <span className="text-gray-400 font-normal">({ogDescription.length}/200)</span>
        </Label>
        <Textarea
          id="ogDescription"
          value={ogDescription}
          onChange={e => onFieldChange('ogDescription', e.target.value)}
          placeholder={postExcerpt || 'Same as post excerpt'}
          maxLength={200}
          rows={3}
          className="mt-1"
        />
      </div>

      <div>
        <Label>
          OG Image <span className="text-gray-400 font-normal">(1200×630 recommended)</span>
        </Label>
        <div className="mt-1 flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Upload Image
          </Button>
          {ogImageUrl && (
            <button
              type="button"
              onClick={() => onFieldChange('ogImageUrl', '')}
              className="text-xs text-red-500 hover:text-red-700"
            >
              Remove
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleImageUpload}
          />
        </div>
        {ogImageUrl && (
          <div className="mt-2 relative w-48 h-24 rounded border overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ogImageUrl} alt="OG preview" className="w-full h-full object-cover" />
          </div>
        )}
      </div>

      {/* LinkedIn Preview Card */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          LinkedIn Preview
        </p>
        <div className="border border-gray-200 rounded-lg overflow-hidden max-w-sm">
          <div className="relative w-full aspect-[1.91/1] bg-gray-100">
            {displayImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={displayImage} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center text-gray-400 text-xs">
                No image
              </div>
            )}
          </div>
          <div className="p-3 bg-white border-t border-gray-100">
            <p className="text-xs text-gray-400 uppercase">emotix.co</p>
            <p className="text-sm font-semibold text-gray-900 mt-0.5 line-clamp-2">{displayTitle}</p>
            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{displayDesc}</p>
          </div>
        </div>
      </div>

      {/* X (Twitter) Preview Card */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          X (Twitter) Preview
        </p>
        <div className="border border-gray-200 rounded-2xl overflow-hidden max-w-sm">
          <div className="relative w-full aspect-[1200/675] bg-gray-100">
            {displayImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={displayImage} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center text-gray-400 text-xs">
                No image
              </div>
            )}
          </div>
          <div className="p-3 bg-white">
            <p className="text-sm font-semibold text-gray-900 line-clamp-1">{displayTitle}</p>
            <p className="text-xs text-gray-500 mt-0.5">emotix.co</p>
          </div>
        </div>
      </div>
    </div>
  );
}
