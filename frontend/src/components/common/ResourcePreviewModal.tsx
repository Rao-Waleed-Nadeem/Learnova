import React, { useEffect, useState } from 'react';
import { X, Download, FileText, AlertCircle, ExternalLink } from 'lucide-react';
import { LearningResource } from '../../types';
import { curriculumApi, ResourcePreviewResponse } from '../../services/api/curriculumApi';
import { RichMarkdownRenderer } from './RichMarkdownRenderer';

interface ResourcePreviewModalProps {
  resource: LearningResource | null;
  onClose: () => void;
  onDownload: (res: LearningResource) => void;
}

export const ResourcePreviewModal: React.FC<ResourcePreviewModalProps> = ({
  resource,
  onClose,
  onDownload,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResourcePreviewResponse | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!resource) {
      setPreview(null);
      setError(null);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    const loadPreview = async () => {
      setLoading(true);
      setError(null);
      setPreview(null);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });

      try {
        const meta = await curriculumApi.previewResource(resource.id);
        if (cancelled) return;
        setPreview(meta);

        if (meta.preview_type === 'pdf' || meta.preview_type === 'image') {
          const { blob } = await curriculumApi.downloadResource(resource.id, true);
          if (cancelled) return;
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || `Unable to load preview for "${resource.title}".`);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPreview();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [resource]);

  if (!resource) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${resource.title}`}
    >
      <div className="bg-white dark:bg-[#181C24] rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl border border-[#D9DEE7] dark:border-[#2D3545] max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#D9DEE7] dark:border-[#2D3545]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#1F2937] dark:text-white truncate">
                {resource.title}
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 font-mono truncate">
                {resource.originalFilename || resource.title}
                {resource.fileSize ? ` • ${resource.fileSize}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(resource)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#5B6472] dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="py-4 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-gray-500 dark:text-gray-400">
              <span className="w-6 h-6 border-2 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin" />
              <span>Loading resource preview...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : preview?.preview_type === 'pdf' && blobUrl ? (
            <div className="space-y-2">
              <iframe
                src={blobUrl}
                title={resource.title}
                className="w-full h-[65vh] rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50"
              />
              <div className="flex justify-end">
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <span>Open PDF in new tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : preview?.preview_type === 'image' && blobUrl ? (
            <div className="flex items-center justify-center bg-gray-50 dark:bg-[#12161F] rounded-xl p-4 border border-gray-200 dark:border-gray-800">
              <img
                src={blobUrl}
                alt={resource.title}
                className="max-h-[65vh] max-w-full rounded-lg object-contain"
              />
            </div>
          ) : preview?.preview_type === 'slides' ? (
            <div className="space-y-4">
              {preview.slides && preview.slides.length > 0 ? (
                preview.slides.map((slide) => (
                  <div
                    key={slide.slide_number}
                    className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-[#12161F] space-y-2"
                  >
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      Slide {slide.slide_number}
                    </span>
                    {slide.lines.length > 0 ? (
                      <div className="space-y-1.5 text-sm text-gray-800 dark:text-gray-200">
                        {slide.lines.map((line, i) => (
                          <p key={i} className={i === 0 ? 'font-bold text-gray-900 dark:text-white' : ''}>
                            {line}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs italic text-gray-400">(Visual/empty slide — download presentation to view graphics)</p>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-gray-500 dark:text-gray-400">No slides found in this presentation.</p>
              )}
            </div>
          ) : preview?.preview_type === 'document' ? (
            <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-[#12161F] space-y-2.5 text-sm text-gray-800 dark:text-gray-200">
              {preview.paragraphs && preview.paragraphs.length > 0 ? (
                preview.paragraphs.map((p, idx) => <p key={idx} className="leading-relaxed">{p}</p>)
              ) : (
                <p className="text-xs text-gray-500 dark:text-gray-400">No text content extracted. Use Download to open locally.</p>
              )}
            </div>
          ) : preview?.preview_type === 'spreadsheet' ? (
            <div className="space-y-5">
              {(preview.sheets || []).map((sheet, idx) => (
                <div key={idx} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">{sheet.name}</h4>
                  <div className="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                        {sheet.rows.map((row, rIdx) => (
                          <tr key={rIdx} className={rIdx === 0 ? 'bg-gray-100 dark:bg-[#12161F] font-semibold' : ''}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3 py-2 text-gray-800 dark:text-gray-200 whitespace-nowrap">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ) : preview?.preview_type === 'text' ? (
            preview.extension === '.md' ? (
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-[#12161F]">
                <RichMarkdownRenderer content={preview.text || ''} />
              </div>
            ) : (
              <pre className="p-4 rounded-xl bg-gray-900 text-gray-100 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                {preview.text || ''}
              </pre>
            )
          ) : (
            <div className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#12161F] text-center space-y-3">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {preview?.message || 'Inline preview is not available for this file format. Click Download above to open it locally.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
