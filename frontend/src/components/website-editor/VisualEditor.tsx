'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    Undo,
    Redo,
    Eye,
    Palette,
    Save,
    Rocket,
    Globe,
    X,
    CheckCircle2,
    AlertCircle,
    Type,
    Link,
    Image,
    Square,
    MousePointer,
    FormInput,
    Heading1
} from 'lucide-react';
import styles from './VisualEditor.module.css';
import { InlineSpinner } from '@/components/loading';

// 🔗 API Base URL - must point to backend, not frontend
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// 🔐 Get auth token from storage (same logic as client.ts)
const getAuthToken = (): string | null => {
    if (typeof window === 'undefined') return null;

    // Try to get token from localStorage first
    let token = localStorage.getItem('auth_token');

    // If not in localStorage, try to get from Zustand store
    if (!token) {
        try {
            const authStorage = localStorage.getItem('auth-storage');
            if (authStorage) {
                const parsed = JSON.parse(authStorage);
                token = parsed?.state?.token || null;
            }
        } catch {
            // Failed to parse auth storage
        }
    }

    return token;
};

interface ThemeVariables {
    [key: string]: string;
}

// 🎨 Helper: Convert RGB/RGBA to Hex
const rgbToHex = (rgb: string): string => {
    if (!rgb || rgb === 'transparent') return '#ffffff';
    if (rgb.startsWith('#')) return rgb;

    const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return '#000000';

    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);

    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
};

// Element type detection for properties panel
type ElementType = 'button' | 'input' | 'link' | 'image' | 'heading' | 'text' | 'container' | 'unknown';

interface SelectedElement {
    element: HTMLElement | null;
    type: ElementType;
    styles: Record<string, string>;
}

interface WebsiteData {
    deliverableId: string;
    projectId: string;
    title: string;
    currentHtml: string;
    deploymentUrl?: string;
    deploymentStatus?: 'live' | 'draft' | 'failed';
    lastDeployedAt?: Date;
    themeVariables?: ThemeVariables;
}

interface VisualEditorProps {
    deliverableId: string;
    onClose?: () => void;
}

/**
 * 🎨 VISUAL WEBSITE EDITOR
 * 
 * WordPress-like editing experience for deployed websites.
 * 
 * Features:
 * - iframe preview with live editing
 * - Theme panel (colors, fonts)
 * - Undo/Redo history
 * - One-click publish
 * - Version history
 */
export default function VisualEditor({ deliverableId, onClose }: VisualEditorProps) {
    const router = useRouter();
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const isEditingRef = useRef(false);  // 🔧 Prevent iframe re-render during text input


    // State
    const [website, setWebsite] = useState<WebsiteData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isDirty, setIsDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [showThemePanel, setShowThemePanel] = useState(false);
    const [showPropertiesPanel, setShowPropertiesPanel] = useState(false);
    const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
    const [initialHtml, setInitialHtml] = useState<string | null>(null);
    const [currentHtml, setCurrentHtml] = useState('');
    const [themeVariables, setThemeVariables] = useState<ThemeVariables>({});

    // History for undo/redo
    const [history, setHistory] = useState<string[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // Load website data
    useEffect(() => {
        loadWebsite();
    }, [deliverableId]);

    const loadWebsite = async () => {
        try {
            setLoading(true);
            setError(null);

            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/website-editor/${deliverableId}/source`, {
                headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) {
                throw new Error('Failed to load website');
            }

            const { data } = await response.json();
            setWebsite(data);
            setInitialHtml(data.currentHtml); // Set initial source for iframe
            setCurrentHtml(data.currentHtml);
            setThemeVariables(data.themeVariables || {});

            // Initialize history
            setHistory([data.currentHtml]);
            setHistoryIndex(0);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load website');
        } finally {
            setLoading(false);
        }
    };

    // Handle iframe load
    const handleIframeLoad = () => {
        if (iframeRef.current) {
            const doc = iframeRef.current.contentDocument;
            if (doc) {
                // Add edit mode styles
                injectEditorStyles(doc);

                // Add click handlers for element selection  
                setupClickHandlers(doc);
            }
        }
    };

    // Inject editor-specific styles
    const injectEditorStyles = (doc: Document) => {
        const style = doc.createElement('style');
        style.id = 'editor-ui-styles';
        style.textContent = `
      * {
        cursor: pointer !important;
      }
      [data-editable]:hover {
        outline: 2px solid #3b82f6 !important;
        outline-offset: 2px;
      }
      [data-selected] {
        outline: 2px solid #22c55e !important;
        outline-offset: 2px;
      }
      [contenteditable="true"] {
        outline: 2px dashed #f59e0b !important;
        background: rgba(245, 158, 11, 0.1);
      }
    `;
        doc.head.appendChild(style);

        // Mark editable elements
        doc.querySelectorAll('h1, h2, h3, h4, h5, h6, p, span, a, button, li').forEach(el => {
            el.setAttribute('data-editable', 'true');
        });
    };

    // 🧹 Clean HTML - Remove editor-specific artifacts
    const getCleanHtml = (doc: Document): string => {
        // Create a clone of the document to manipulate without affecting the live editor
        const clone = doc.cloneNode(true) as Document;

        // Remove editor UI styles (these are only for the editor, not for the live site)
        const editorStyles = clone.getElementById('editor-ui-styles');
        if (editorStyles) editorStyles.remove();

        // NOTE: We DO NOT remove 'editor-theme-override', 'editor-font-override', 'editor-font-link', or 'editor-hover-styles'
        // These are user-intended theme/hover changes that should be deployed to the live site.

        // Remove legacy editor styles (by content detection - old editor artifacts)
        const allStyles = clone.getElementsByTagName('style');
        for (let i = allStyles.length - 1; i >= 0; i--) {
            const style = allStyles[i];
            // Only remove styles that contain editor-specific cursor rules (not theme/hover overrides)
            if (style.textContent &&
                style.textContent.includes('cursor: pointer !important') &&
                !style.id) {  // Don't remove styles with IDs (they are intentional)
                style.remove();
            }
        }

        // Remove data attributes and contenteditable (but keep data-hover-id for hover styles)
        const elements = clone.querySelectorAll('*');
        elements.forEach(el => {
            el.removeAttribute('data-editable');
            el.removeAttribute('data-selected');
            el.removeAttribute('contenteditable');
            el.removeAttribute('spellcheck');
            // NOTE: We keep 'data-hover-id' as it's needed for hover CSS selectors

            // Remove empty class attributes if they became empty
            if (el.getAttribute('class') === '') {
                el.removeAttribute('class');
            }
        });

        const doctype = doc.doctype
            ? `<!DOCTYPE ${doc.doctype.name}${doc.doctype.publicId ? ` PUBLIC "${doc.doctype.publicId}"` : ''}${doc.doctype.systemId ? ` "${doc.doctype.systemId}"` : ''}>\n`
            : '<!DOCTYPE html>\n';

        return doctype + clone.documentElement.outerHTML;
    };

    // 🔍 Detect element type for properties panel
    const detectElementType = (el: HTMLElement): ElementType => {
        const tagName = el.tagName.toLowerCase();
        const className = el.className?.toLowerCase() || '';

        if (tagName === 'button' || className.includes('btn') || className.includes('cta')) {
            return 'button';
        }
        if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
            return 'input';
        }
        if (tagName === 'a') {
            return 'link';
        }
        if (tagName === 'img') {
            return 'image';
        }
        if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tagName)) {
            return 'heading';
        }
        if (['p', 'span', 'li', 'label'].includes(tagName)) {
            return 'text';
        }
        if (['div', 'section', 'article', 'header', 'footer', 'nav'].includes(tagName)) {
            return 'container';
        }
        return 'unknown';
    };

    // 📋 Get computed styles for an element
    const getElementStyles = (el: HTMLElement): Record<string, string> => {
        const computed = window.getComputedStyle(el);
        return {
            color: computed.color,
            backgroundColor: computed.backgroundColor,
            fontSize: computed.fontSize,
            fontWeight: computed.fontWeight,
            fontFamily: computed.fontFamily,
            padding: computed.padding,
            margin: computed.margin,
            borderRadius: computed.borderRadius,
            borderColor: computed.borderColor,
            borderWidth: computed.borderWidth,
            textAlign: computed.textAlign,
            width: computed.width,
            height: computed.height,
        };
    };

    // Setup click handlers for element editing
    const setupClickHandlers = (doc: Document) => {
        doc.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            const target = e.target as HTMLElement;

            // Clear previous selection
            doc.querySelectorAll('[data-selected]').forEach(el => {
                el.removeAttribute('data-selected');
                el.removeAttribute('contenteditable');
            });

            // Select clicked element
            if (target.hasAttribute('data-editable')) {
                target.setAttribute('data-selected', 'true');
                target.setAttribute('contenteditable', 'true');
                target.focus();

                // Detect element type and open properties panel
                const elementType = detectElementType(target);
                const styles = getElementStyles(target);

                setSelectedElement({
                    element: target,
                    type: elementType,
                    styles
                });
                setShowPropertiesPanel(true);
                setShowThemePanel(false); // Close theme panel when element selected
            } else {
                // Clicked outside editable element - close properties panel
                setSelectedElement(null);
                setShowPropertiesPanel(false);
            }
        });

        // Track content changes - debounced to avoid too many state updates
        let debounceTimer: NodeJS.Timeout;
        doc.addEventListener('input', () => {
            isEditingRef.current = true;
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                const cleanHtml = getCleanHtml(doc);
                handleHtmlChange(cleanHtml);
                isEditingRef.current = false;
            }, 500);  // Debounce 500ms
        });
    };

    // 🎨 Update element style (for properties panel)
    const updateElementStyle = (property: string, value: string) => {
        if (!selectedElement?.element || !iframeRef.current) return;

        const el = selectedElement.element;
        const doc = iframeRef.current.contentDocument;
        if (!doc) return;

        // Apply the style directly to the element
        (el.style as any)[property] = value;

        // Update the selected element state with new styles
        setSelectedElement(prev => prev ? {
            ...prev,
            styles: { ...prev.styles, [property]: value }
        } : null);

        // Save to HTML
        const cleanHtml = getCleanHtml(doc);
        setCurrentHtml(cleanHtml);
        setIsDirty(true);

        // Add to history
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(cleanHtml);
            return newHistory.slice(-50);
        });
        setHistoryIndex(prev => Math.min(prev + 1, 49));
    };

    // 🔗 Update element attribute (for links, images, etc.)
    const updateElementAttribute = (attribute: string, value: string) => {
        if (!selectedElement?.element || !iframeRef.current) return;

        const el = selectedElement.element;
        const doc = iframeRef.current.contentDocument;
        if (!doc) return;

        el.setAttribute(attribute, value);

        // Save to HTML
        const cleanHtml = getCleanHtml(doc);
        setCurrentHtml(cleanHtml);
        setIsDirty(true);

        // Add to history
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(cleanHtml);
            return newHistory.slice(-50);
        });
        setHistoryIndex(prev => Math.min(prev + 1, 49));
    };

    // 🎯 Update element hover style (requires CSS injection)
    const updateElementHoverStyle = (property: string, value: string) => {
        if (!selectedElement?.element || !iframeRef.current) return;

        const el = selectedElement.element;
        const doc = iframeRef.current.contentDocument;
        if (!doc) return;

        // Create a unique identifier for this element if it doesn't have one
        let elementId = el.getAttribute('data-hover-id');
        if (!elementId) {
            elementId = 'hover-' + Math.random().toString(36).substr(2, 9);
            el.setAttribute('data-hover-id', elementId);
        }

        // Get or create the hover styles container
        let hoverStylesContainer = doc.getElementById('editor-hover-styles');
        if (!hoverStylesContainer) {
            hoverStylesContainer = doc.createElement('style');
            hoverStylesContainer.id = 'editor-hover-styles';
            doc.head.appendChild(hoverStylesContainer);
        }

        // Parse existing hover styles
        const existingStyles = hoverStylesContainer.textContent || '';
        const styleLines = existingStyles.split('\n').filter(line => line.trim());

        // Find or create the rule for this element
        const selectorPattern = `[data-hover-id="${elementId}"]:hover`;
        let ruleIndex = styleLines.findIndex(line => line.includes(selectorPattern));

        // Extract current properties for this element
        let currentProps: Record<string, string> = {};
        if (ruleIndex !== -1) {
            const match = styleLines[ruleIndex].match(/\{([^}]*)\}/);
            if (match) {
                match[1].split(';').forEach(prop => {
                    const [key, val] = prop.split(':').map(s => s.trim());
                    if (key && val) currentProps[key] = val;
                });
            }
        }

        // Update the property (convert camelCase to kebab-case)
        const kebabProperty = property.replace(/([A-Z])/g, '-$1').toLowerCase();
        currentProps[kebabProperty] = value + ' !important';

        // Build the new rule
        const propsString = Object.entries(currentProps)
            .map(([k, v]) => `${k}: ${v}`)
            .join('; ');
        const newRule = `${selectorPattern} { ${propsString}; transition: all 0.2s ease !important; }`;

        // Update or add the rule
        if (ruleIndex !== -1) {
            styleLines[ruleIndex] = newRule;
        } else {
            styleLines.push(newRule);
        }

        hoverStylesContainer.textContent = styleLines.join('\n');

        // Save to HTML
        const cleanHtml = getCleanHtml(doc);
        setCurrentHtml(cleanHtml);
        setIsDirty(true);

        // Add to history
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(cleanHtml);
            return newHistory.slice(-50);
        });
        setHistoryIndex(prev => Math.min(prev + 1, 49));
    };

    // Handle HTML changes
    const handleHtmlChange = useCallback((newHtml: string) => {
        setCurrentHtml(newHtml);
        setIsDirty(true);

        // Add to history (remove future states if we're not at the end)
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(newHtml);
            // Keep max 50 history states
            return newHistory.slice(-50);
        });
        setHistoryIndex(prev => Math.min(prev + 1, 49));
    }, [historyIndex]);

    // Undo
    const handleUndo = () => {
        if (historyIndex > 0) {
            const newIndex = historyIndex - 1;
            const previousHtml = history[newIndex];
            setHistoryIndex(newIndex);
            setCurrentHtml(previousHtml);
            setInitialHtml(previousHtml); // Update iframe srcDoc to trigger re-render
            setIsDirty(true);
        }
    };

    // Redo
    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const newIndex = historyIndex + 1;
            const nextHtml = history[newIndex];
            setHistoryIndex(newIndex);
            setCurrentHtml(nextHtml);
            setInitialHtml(nextHtml); // Update iframe srcDoc to trigger re-render
            setIsDirty(true);
        }
    };

    // Save changes
    const handleSave = async () => {
        if (!website || !isDirty) return;

        try {
            setSaving(true);

            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/website-editor/${deliverableId}/save`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    html: currentHtml,
                    changeDescription: 'Visual editor changes',
                }),
            });

            if (!response.ok) {
                throw new Error('Failed to save changes');
            }

            setIsDirty(false);
            // Show success toast or notification
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to save');
        } finally {
            setSaving(false);
        }
    };

    // Publish (redeploy)
    const handlePublish = async () => {
        if (!website) return;

        // Save first if there are unsaved changes
        if (isDirty) {
            await handleSave();
        }

        try {
            setPublishing(true);

            const token = getAuthToken();
            const response = await fetch(`${API_BASE_URL}/api/website-editor/${deliverableId}/publish`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) {
                throw new Error('Failed to publish');
            }

            const { data } = await response.json();

            // Update deployment URL
            setWebsite(prev => prev ? {
                ...prev,
                deploymentUrl: data.url,
                deploymentStatus: 'live',
            } : null);

            // Show success notification
            alert(`Website published! View at: ${data.url}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to publish');
        } finally {
            setPublishing(false);
        }
    };

    // Update theme variable
    const handleThemeChange = async (varName: string, value: string) => {
        // Update local state
        setThemeVariables(prev => ({ ...prev, [varName]: value }));

        // Update CSS in iframe - direct style manipulation for immediate visual feedback
        if (iframeRef.current) {
            const doc = iframeRef.current.contentDocument;
            if (doc) {
                // Handle font-family specially - inject as a style rule
                if (varName === 'font-family') {
                    // Remove any existing font override
                    const existingFontStyle = doc.getElementById('editor-font-override');
                    if (existingFontStyle) existingFontStyle.remove();

                    // Load the font from Google Fonts
                    const fontName = value.split(',')[0].replace(/'/g, '').trim();
                    let existingLink = doc.getElementById('editor-font-link') as HTMLLinkElement;
                    if (!existingLink) {
                        existingLink = doc.createElement('link');
                        existingLink.id = 'editor-font-link';
                        existingLink.rel = 'stylesheet';
                        doc.head.appendChild(existingLink);
                    }
                    existingLink.href = `https://fonts.googleapis.com/css2?family=${fontName.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`;

                    // Add new font style
                    const fontStyle = doc.createElement('style');
                    fontStyle.id = 'editor-font-override';
                    fontStyle.textContent = `
                        body, html, * {
                            font-family: ${value} !important;
                        }
                    `;
                    doc.head.appendChild(fontStyle);
                } else {
                    // Get or create the theme override style block
                    let themeStyle = doc.getElementById('editor-theme-override');
                    if (!themeStyle) {
                        themeStyle = doc.createElement('style');
                        themeStyle.id = 'editor-theme-override';
                        doc.head.appendChild(themeStyle);
                    }

                    // Build CSS based on variable type
                    const currentVars = { ...themeVariables, [varName]: value };

                    themeStyle.textContent = `
                        /* Button Styles */
                        .cta-button, button:not(.mobile-menu-toggle), [class*="btn"], a.cta-button {
                            ${currentVars['btn-bg'] ? `background-color: ${currentVars['btn-bg']} !important;` : ''}
                            ${currentVars['btn-text'] ? `color: ${currentVars['btn-text']} !important;` : ''}
                            ${currentVars['btn-radius'] ? `border-radius: ${currentVars['btn-radius']}px !important;` : ''}
                        }
                        .cta-button:hover, button:not(.mobile-menu-toggle):hover, [class*="btn"]:hover {
                            ${currentVars['btn-hover'] ? `background-color: ${currentVars['btn-hover']} !important;` : ''}
                        }
                        
                        /* Heading Styles */
                        h1, h2, h3, h4, h5, h6 {
                            ${currentVars['heading-color'] ? `color: ${currentVars['heading-color']} !important;` : ''}
                            ${currentVars['heading-size'] ? `font-size: ${currentVars['heading-size']} !important;` : ''}
                        }
                        
                        /* Body Text Styles */
                        p, span:not(.logo span), li, label {
                            ${currentVars['text-color'] ? `color: ${currentVars['text-color']} !important;` : ''}
                            ${currentVars['body-size'] ? `font-size: ${currentVars['body-size']} !important;` : ''}
                        }
                        
                        /* Link Styles */
                        a:not(.cta-button):not(.logo):not(.footer-logo) {
                            ${currentVars['link-color'] ? `color: ${currentVars['link-color']} !important;` : ''}
                        }
                        
                        /* Input Styles */
                        input, textarea, select {
                            ${currentVars['input-bg'] ? `background-color: ${currentVars['input-bg']} !important;` : ''}
                            ${currentVars['input-border'] ? `border-color: ${currentVars['input-border']} !important;` : ''}
                            ${currentVars['input-text'] ? `color: ${currentVars['input-text']} !important;` : ''}
                        }
                        
                        /* Background */
                        body {
                            ${currentVars['page-bg'] ? `background-color: ${currentVars['page-bg']} !important;` : ''}
                        }
                    `;
                }

                // Update currentHtml with new content including changes
                const cleanHtml = getCleanHtml(doc);

                setCurrentHtml(cleanHtml);
                setIsDirty(true);

                // Add to history
                setHistory(prev => {
                    const newHistory = prev.slice(0, historyIndex + 1);
                    newHistory.push(cleanHtml);
                    return newHistory.slice(-50);
                });
                setHistoryIndex(prev => Math.min(prev + 1, 49));
            }
        }
    };

    // Preview in new tab
    const handlePreview = () => {
        const blob = new Blob([currentHtml], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
    };

    // View live site
    const handleViewLive = () => {
        if (website?.deploymentUrl) {
            window.open(website.deploymentUrl, '_blank');
        }
    };

    if (loading) {
        return (
            <div className={styles.container}>
                <div className={styles.loading}>
                    <div className={styles.spinner} />
                    <p>Loading website editor...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.container}>
                <div className={styles.error}>
                    <h2>Error</h2>
                    <p>{error}</p>
                    <button onClick={loadWebsite}>Try Again</button>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            {/* Toolbar */}
            <header className={styles.toolbar}>
                <div className={styles.toolbarLeft}>
                    <button
                        className={styles.backButton}
                        onClick={onClose || (() => router.back())}
                    >
                        <ArrowLeft size={16} />
                        <span>Back</span>
                    </button>
                    <h1 className={styles.title}>{website?.title}</h1>
                    {isDirty && <span className={styles.unsavedBadge}>Unsaved changes</span>}
                </div>

                <div className={styles.toolbarCenter}>
                    <button
                        className={styles.iconButton}
                        onClick={handleUndo}
                        disabled={historyIndex <= 0}
                        title="Undo"
                    >
                        <Undo size={18} />
                    </button>
                    <button
                        className={styles.iconButton}
                        onClick={handleRedo}
                        disabled={historyIndex >= history.length - 1}
                        title="Redo"
                    >
                        <Redo size={18} />
                    </button>
                    <button
                        className={styles.iconButton}
                        onClick={handlePreview}
                        title="Preview in new tab"
                    >
                        <Eye size={18} />
                    </button>
                </div>

                <div className={styles.toolbarRight}>
                    <button
                        className={styles.themeButton}
                        onClick={() => setShowThemePanel(!showThemePanel)}
                    >
                        <Palette size={16} />
                        <span>Theme</span>
                    </button>
                    <button
                        className={styles.saveButton}
                        onClick={handleSave}
                        disabled={!isDirty || saving}
                    >
                        {saving ? <InlineSpinner size="md" /> : <Save size={16} />}
                        <span>{saving ? 'Saving...' : 'Save'}</span>
                    </button>
                    <button
                        className={styles.publishButton}
                        onClick={handlePublish}
                        disabled={publishing}
                    >
                        {publishing ? <InlineSpinner size="md" /> : <Rocket size={16} />}
                        <span>{publishing ? 'Publishing...' : 'Publish'}</span>
                    </button>
                    {website?.deploymentUrl && (
                        <button
                            className={styles.liveButton}
                            onClick={handleViewLive}
                        >
                            <Globe size={16} />
                            <span>View Live</span>
                        </button>
                    )}
                </div>
            </header>

            {/* Main Content */}
            <div className={styles.editorArea}>
                {/* iframe Preview */}
                <div className={styles.previewContainer}>
                    <iframe
                        ref={iframeRef}
                        className={styles.previewIframe}
                        title="Website Preview"
                        srcDoc={initialHtml || ''}
                        onLoad={handleIframeLoad}
                    />
                </div>

                {/* Theme Panel (slide-out) */}
                {showThemePanel && (
                    <div className={styles.themePanel}>
                        <div className={styles.themePanelHeader}>
                            <h2>🎨 Theme Settings</h2>
                            <button onClick={() => setShowThemePanel(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className={styles.themePanelContent}>
                            {/* Colors Section */}
                            <div className={styles.themeSection}>
                                <h3>🎨 Colors</h3>
                                <div className={styles.themeRow}>
                                    <label>Page Background</label>
                                    <input
                                        type="color"
                                        value={themeVariables['page-bg'] || '#ffffff'}
                                        onChange={(e) => handleThemeChange('page-bg', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Text Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['text-color'] || '#333333'}
                                        onChange={(e) => handleThemeChange('text-color', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Heading Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['heading-color'] || '#111111'}
                                        onChange={(e) => handleThemeChange('heading-color', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Link Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['link-color'] || '#0066cc'}
                                        onChange={(e) => handleThemeChange('link-color', e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* Typography Section */}
                            <div className={styles.themeSection}>
                                <h3>🔤 Typography</h3>
                                <div className={styles.themeRow}>
                                    <label>Font Family</label>
                                    <select
                                        value={themeVariables['font-family'] || "'Inter', sans-serif"}
                                        onChange={(e) => handleThemeChange('font-family', e.target.value)}
                                    >
                                        <option value="'Inter', sans-serif">Inter</option>
                                        <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
                                        <option value="'Space Grotesk', sans-serif">Space Grotesk</option>
                                        <option value="'DM Sans', sans-serif">DM Sans</option>
                                        <option value="'Poppins', sans-serif">Poppins</option>
                                        <option value="'Outfit', sans-serif">Outfit</option>
                                        <option value="'Roboto', sans-serif">Roboto</option>
                                        <option value="'Open Sans', sans-serif">Open Sans</option>
                                        <option value="'Montserrat', sans-serif">Montserrat</option>
                                        <option value="'Playfair Display', serif">Playfair Display</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Body Text Size</label>
                                    <select
                                        value={themeVariables['body-size'] || '16px'}
                                        onChange={(e) => handleThemeChange('body-size', e.target.value)}
                                    >
                                        <option value="14px">Small (14px)</option>
                                        <option value="16px">Medium (16px)</option>
                                        <option value="18px">Large (18px)</option>
                                        <option value="20px">Extra Large (20px)</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Heading Size</label>
                                    <select
                                        value={themeVariables['heading-size'] || ''}
                                        onChange={(e) => handleThemeChange('heading-size', e.target.value)}
                                    >
                                        <option value="">Default</option>
                                        <option value="1.5em">Smaller</option>
                                        <option value="2em">Normal</option>
                                        <option value="2.5em">Larger</option>
                                        <option value="3em">Extra Large</option>
                                    </select>
                                </div>
                            </div>

                            {/* Buttons Section */}
                            <div className={styles.themeSection}>
                                <h3>🔘 Buttons</h3>
                                <div className={styles.themeRow}>
                                    <label>Button Background</label>
                                    <input
                                        type="color"
                                        value={themeVariables['btn-bg'] || '#FF6B35'}
                                        onChange={(e) => handleThemeChange('btn-bg', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Button Text Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['btn-text'] || '#ffffff'}
                                        onChange={(e) => handleThemeChange('btn-text', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Button Hover Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['btn-hover'] || '#e55a2b'}
                                        onChange={(e) => handleThemeChange('btn-hover', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Button Border Radius</label>
                                    <select
                                        value={themeVariables['btn-radius'] || '8'}
                                        onChange={(e) => handleThemeChange('btn-radius', e.target.value)}
                                    >
                                        <option value="0">Square (0px)</option>
                                        <option value="4">Slightly Rounded (4px)</option>
                                        <option value="8">Rounded (8px)</option>
                                        <option value="12">More Rounded (12px)</option>
                                        <option value="20">Very Rounded (20px)</option>
                                        <option value="50">Pill (50px)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Inputs Section */}
                            <div className={styles.themeSection}>
                                <h3>📝 Form Inputs</h3>
                                <div className={styles.themeRow}>
                                    <label>Input Background</label>
                                    <input
                                        type="color"
                                        value={themeVariables['input-bg'] || '#ffffff'}
                                        onChange={(e) => handleThemeChange('input-bg', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Input Border Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['input-border'] || '#cccccc'}
                                        onChange={(e) => handleThemeChange('input-border', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Input Text Color</label>
                                    <input
                                        type="color"
                                        value={themeVariables['input-text'] || '#333333'}
                                        onChange={(e) => handleThemeChange('input-text', e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Element Properties Panel (slide-out) */}
                {showPropertiesPanel && selectedElement && (
                    <div className={styles.propertiesPanel}>
                        <div className={styles.propertiesPanelHeader}>
                            <h2>
                                {selectedElement.type === 'button' && <Square size={18} />}
                                {selectedElement.type === 'input' && <FormInput size={18} />}
                                {selectedElement.type === 'link' && <Link size={18} />}
                                {selectedElement.type === 'image' && <Image size={18} />}
                                {selectedElement.type === 'heading' && <Heading1 size={18} />}
                                {selectedElement.type === 'text' && <Type size={18} />}
                                {selectedElement.type === 'container' && <Square size={18} />}
                                {selectedElement.type === 'unknown' && <MousePointer size={18} />}
                                <span style={{ marginLeft: '8px', textTransform: 'capitalize' }}>
                                    {selectedElement.type} Settings
                                </span>
                            </h2>
                            <button onClick={() => { setShowPropertiesPanel(false); setSelectedElement(null); }}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className={styles.propertiesPanelContent}>
                            {/* Common styles for all elements */}
                            <div className={styles.themeSection}>
                                <h3>🎨 Colors</h3>
                                <div className={styles.themeRow}>
                                    <label>Text Color</label>
                                    <input
                                        type="color"
                                        value={selectedElement.styles.color?.startsWith('rgb')
                                            ? rgbToHex(selectedElement.styles.color)
                                            : selectedElement.styles.color || '#000000'}
                                        onChange={(e) => updateElementStyle('color', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Background</label>
                                    <input
                                        type="color"
                                        value={selectedElement.styles.backgroundColor?.startsWith('rgb')
                                            ? rgbToHex(selectedElement.styles.backgroundColor)
                                            : selectedElement.styles.backgroundColor || '#ffffff'}
                                        onChange={(e) => updateElementStyle('backgroundColor', e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* Typography section */}
                            <div className={styles.themeSection}>
                                <h3>🔤 Typography</h3>
                                <div className={styles.themeRow}>
                                    <label>Font Size</label>
                                    <select
                                        value={selectedElement.styles.fontSize || '16px'}
                                        onChange={(e) => updateElementStyle('fontSize', e.target.value)}
                                    >
                                        <option value="12px">12px</option>
                                        <option value="14px">14px</option>
                                        <option value="16px">16px</option>
                                        <option value="18px">18px</option>
                                        <option value="20px">20px</option>
                                        <option value="24px">24px</option>
                                        <option value="28px">28px</option>
                                        <option value="32px">32px</option>
                                        <option value="40px">40px</option>
                                        <option value="48px">48px</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Font Weight</label>
                                    <select
                                        value={selectedElement.styles.fontWeight || '400'}
                                        onChange={(e) => updateElementStyle('fontWeight', e.target.value)}
                                    >
                                        <option value="300">Light (300)</option>
                                        <option value="400">Normal (400)</option>
                                        <option value="500">Medium (500)</option>
                                        <option value="600">Semi-Bold (600)</option>
                                        <option value="700">Bold (700)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Button-specific settings */}
                            {selectedElement.type === 'button' && (
                                <div className={styles.themeSection}>
                                    <h3>🔘 Button Style</h3>
                                    <div className={styles.themeRow}>
                                        <label>Border Radius</label>
                                        <select
                                            value={Math.round(parseFloat(selectedElement.styles.borderRadius || '0')) + 'px'}
                                            onChange={(e) => updateElementStyle('borderRadius', e.target.value)}
                                        >
                                            <option value="0px">Square</option>
                                            <option value="4px">Slightly Rounded</option>
                                            <option value="8px">Rounded</option>
                                            <option value="12px">More Rounded</option>
                                            <option value="20px">Very Rounded</option>
                                            <option value="50px">Pill</option>
                                        </select>
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Padding</label>
                                        <select
                                            onChange={(e) => updateElementStyle('padding', e.target.value)}
                                        >
                                            <option value="">Keep Current</option>
                                            <option value="8px 16px">Small</option>
                                            <option value="12px 24px">Medium</option>
                                            <option value="16px 32px">Large</option>
                                            <option value="20px 40px">Extra Large</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Link-specific settings */}
                            {selectedElement.type === 'link' && (
                                <div className={styles.themeSection}>
                                    <h3>🔗 Link Settings</h3>
                                    <div className={styles.themeRow}>
                                        <label>URL</label>
                                        <input
                                            type="text"
                                            placeholder="https://..."
                                            defaultValue={selectedElement.element?.getAttribute('href') || ''}
                                            onBlur={(e) => updateElementAttribute('href', e.target.value)}
                                            className={styles.textInput}
                                        />
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Open in</label>
                                        <select
                                            defaultValue={selectedElement.element?.getAttribute('target') || '_self'}
                                            onChange={(e) => updateElementAttribute('target', e.target.value)}
                                        >
                                            <option value="_self">Same Tab</option>
                                            <option value="_blank">New Tab</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Image-specific settings */}
                            {selectedElement.type === 'image' && (
                                <div className={styles.themeSection}>
                                    <h3>🖼️ Image Settings</h3>
                                    <div className={styles.themeRow}>
                                        <label>Image URL</label>
                                        <input
                                            type="text"
                                            placeholder="https://..."
                                            defaultValue={selectedElement.element?.getAttribute('src') || ''}
                                            onBlur={(e) => updateElementAttribute('src', e.target.value)}
                                            className={styles.textInput}
                                        />
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Alt Text</label>
                                        <input
                                            type="text"
                                            placeholder="Describe the image"
                                            defaultValue={selectedElement.element?.getAttribute('alt') || ''}
                                            onBlur={(e) => updateElementAttribute('alt', e.target.value)}
                                            className={styles.textInput}
                                        />
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Border Radius</label>
                                        <select
                                            value={Math.round(parseFloat(selectedElement.styles.borderRadius || '0')) + 'px'}
                                            onChange={(e) => updateElementStyle('borderRadius', e.target.value)}
                                        >
                                            <option value="0px">None</option>
                                            <option value="8px">Rounded</option>
                                            <option value="16px">More Rounded</option>
                                            <option value="50%">Circle</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Input-specific settings */}
                            {selectedElement.type === 'input' && (
                                <div className={styles.themeSection}>
                                    <h3>📝 Input Settings</h3>
                                    <div className={styles.themeRow}>
                                        <label>Placeholder</label>
                                        <input
                                            type="text"
                                            placeholder="Placeholder text"
                                            defaultValue={selectedElement.element?.getAttribute('placeholder') || ''}
                                            onBlur={(e) => updateElementAttribute('placeholder', e.target.value)}
                                            className={styles.textInput}
                                        />
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Border Color</label>
                                        <input
                                            type="color"
                                            value={selectedElement.styles.borderColor?.startsWith('rgb')
                                                ? rgbToHex(selectedElement.styles.borderColor)
                                                : selectedElement.styles.borderColor || '#cccccc'}
                                            onChange={(e) => updateElementStyle('borderColor', e.target.value)}
                                        />
                                    </div>
                                    <div className={styles.themeRow}>
                                        <label>Border Radius</label>
                                        <select
                                            value={Math.round(parseFloat(selectedElement.styles.borderRadius || '0')) + 'px'}
                                            onChange={(e) => updateElementStyle('borderRadius', e.target.value)}
                                        >
                                            <option value="0px">None</option>
                                            <option value="4px">Slight</option>
                                            <option value="8px">Rounded</option>
                                            <option value="12px">More Rounded</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Spacing section for all elements */}
                            <div className={styles.themeSection}>
                                <h3>📐 Spacing</h3>
                                <div className={styles.themeRow}>
                                    <label>Padding</label>
                                    <select onChange={(e) => updateElementStyle('padding', e.target.value)}>
                                        <option value="">Keep Current</option>
                                        <option value="0">None</option>
                                        <option value="8px">Small (8px)</option>
                                        <option value="16px">Medium (16px)</option>
                                        <option value="24px">Large (24px)</option>
                                        <option value="32px">Extra Large (32px)</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Margin</label>
                                    <select onChange={(e) => updateElementStyle('margin', e.target.value)}>
                                        <option value="">Keep Current</option>
                                        <option value="0">None</option>
                                        <option value="8px">Small (8px)</option>
                                        <option value="16px">Medium (16px)</option>
                                        <option value="24px">Large (24px)</option>
                                        <option value="32px auto">Center Horizontally</option>
                                    </select>
                                </div>
                            </div>

                            {/* Hover Effects section */}
                            <div className={styles.themeSection}>
                                <h3>✨ Hover Effects</h3>
                                <div className={styles.themeRow}>
                                    <label>Hover Background</label>
                                    <input
                                        type="color"
                                        defaultValue="#000000"
                                        onChange={(e) => updateElementHoverStyle('backgroundColor', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Hover Text Color</label>
                                    <input
                                        type="color"
                                        defaultValue="#ffffff"
                                        onChange={(e) => updateElementHoverStyle('color', e.target.value)}
                                    />
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Hover Scale</label>
                                    <select onChange={(e) => updateElementHoverStyle('transform', e.target.value ? `scale(${e.target.value})` : 'none')}>
                                        <option value="">No Scale</option>
                                        <option value="0.95">Shrink (95%)</option>
                                        <option value="1.02">Subtle Grow (102%)</option>
                                        <option value="1.05">Grow (105%)</option>
                                        <option value="1.1">Large Grow (110%)</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Hover Opacity</label>
                                    <select onChange={(e) => updateElementHoverStyle('opacity', e.target.value)}>
                                        <option value="">No Change</option>
                                        <option value="0.9">90%</option>
                                        <option value="0.8">80%</option>
                                        <option value="0.7">70%</option>
                                        <option value="0.5">50%</option>
                                    </select>
                                </div>
                                <div className={styles.themeRow}>
                                    <label>Hover Shadow</label>
                                    <select onChange={(e) => updateElementHoverStyle('boxShadow', e.target.value)}>
                                        <option value="">No Shadow</option>
                                        <option value="0 2px 8px rgba(0,0,0,0.1)">Subtle</option>
                                        <option value="0 4px 12px rgba(0,0,0,0.15)">Medium</option>
                                        <option value="0 8px 24px rgba(0,0,0,0.2)">Large</option>
                                        <option value="0 12px 36px rgba(0,0,0,0.25)">Extra Large</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Status bar */}
            <footer className={styles.statusBar}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {website?.deploymentStatus === 'live' && (
                        <>
                            <CheckCircle2 size={14} color="#22c55e" />
                            <span style={{ color: '#22c55e' }}>Live</span>
                        </>
                    )}
                    {website?.deploymentStatus === 'draft' && (
                        <>
                            <AlertCircle size={14} color="#f59e0b" />
                            <span style={{ color: '#f59e0b' }}>Draft (unpublished changes)</span>
                        </>
                    )}
                    {website?.deploymentStatus === 'failed' && (
                        <>
                            <AlertCircle size={14} color="#ef4444" />
                            <span style={{ color: '#ef4444' }}>Deployment failed</span>
                        </>
                    )}
                </div>
                {website?.deploymentUrl && (
                    <span className={styles.deploymentUrl}>{website.deploymentUrl}</span>
                )}
            </footer>
        </div>
    );
}
