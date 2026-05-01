import React, { useState, useMemo } from 'react';
import { TaskDeliveryPackage, Artifact } from '@/types/deliveryPackage';
import {
    Folder,
    FileCode,
    FileJson,
    FileText,
    ChevronRight,
    ChevronDown,
    Download,
    Copy,
    Check
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface CodebaseProductViewProps {
    package: TaskDeliveryPackage;
}

interface FileNode {
    id: string;
    name: string;
    type: 'file' | 'folder';
    children?: FileNode[];
    artifact?: Artifact;
    path: string;
}

// Helper to build file tree from artifacts
// Assuming artifact titles mimic file paths (e.g. "src/components/Button.tsx")
const buildFileTree = (artifacts: Artifact[]): FileNode[] => {
    const root: FileNode[] = [];
    const map: Record<string, FileNode> = {};

    // Filter for code-related artifacts
    const codeArtifacts = artifacts.filter(a =>
        ['code_component', 'code_module', 'api_documentation', 'database_schema', 'technical_architecture'].includes(a.type)
    );

    codeArtifacts.forEach(artifact => {
        const parts = artifact.title.split('/'); // Naive path splitting
        let currentPath = '';

        parts.forEach((part, index) => {
            const isFile = index === parts.length - 1;
            const parentPath = currentPath;
            currentPath = currentPath ? `${currentPath}/${part}` : part;

            if (!map[currentPath]) {
                const node: FileNode = {
                    id: currentPath,
                    name: part,
                    type: isFile ? 'file' : 'folder',
                    children: isFile ? undefined : [],
                    artifact: isFile ? artifact : undefined,
                    path: currentPath
                };
                map[currentPath] = node;

                if (parentPath) {
                    const parent = map[parentPath];
                    if (parent && parent.children) {
                        // Avoid duplicates
                        if (!parent.children.find(c => c.name === part)) {
                            parent.children.push(node);
                        }
                    }
                } else {
                    // Root level
                    if (!root.find(n => n.name === part)) {
                        root.push(node);
                    }
                }
            }
        });
    });

    // If no "paths" found, valid artifacts are just added as flat files
    if (root.length === 0 && codeArtifacts.length > 0) {
        codeArtifacts.forEach(a => {
            root.push({
                id: a.id,
                name: a.title,
                type: 'file',
                artifact: a,
                path: a.title
            });
        });
    }

    return root;
};

const FileIcon = ({ name }: { name: string }) => {
    if (name.endsWith('.json')) return <FileJson size={14} className="text-yellow-500" />;
    if (name.endsWith('.md')) return <FileText size={14} className="text-blue-500" />;
    if (name.endsWith('.ts') || name.endsWith('.tsx') || name.endsWith('.js')) return <FileCode size={14} className="text-blue-600" />;
    return <FileCode size={14} className="text-gray-500" />;
};

const FileTreeNode = ({
    node,
    level,
    selectedId,
    onSelect
}: {
    node: FileNode;
    level: number;
    selectedId: string | null;
    onSelect: (node: FileNode) => void;
}) => {
    const [expanded, setExpanded] = useState(true);
    const isSelected = selectedId === node.id;

    const handleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (node.type === 'folder') {
            setExpanded(!expanded);
        } else {
            onSelect(node);
        }
    };

    return (
        <div>
            <div
                className={`
          flex items-center gap-1.5 py-1 px-2 cursor-pointer select-none text-sm
          ${isSelected ? 'bg-blue-100 text-blue-900' : 'hover:bg-gray-100 text-gray-700'}
        `}
                style={{ paddingLeft: `${level * 12 + 8}px` }}
                onClick={handleClick}
            >
                {node.type === 'folder' && (
                    <span className="text-gray-400">
                        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </span>
                )}
                {node.type === 'folder' ? (
                    <Folder size={14} className="text-blue-400" />
                ) : (
                    <FileIcon name={node.name} />
                )}
                <span className="truncate">{node.name}</span>
            </div>
            {node.type === 'folder' && expanded && node.children && (
                <div>
                    {node.children.map(child => (
                        <FileTreeNode
                            key={child.id}
                            node={child}
                            level={level + 1}
                            selectedId={selectedId}
                            onSelect={onSelect}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

export const CodebaseProductView: React.FC<CodebaseProductViewProps> = ({ package: pkg }) => {
    const fileTree = useMemo(() => buildFileTree(pkg.artifacts), [pkg.artifacts]);
    const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
    const [copied, setCopied] = useState(false);

    // Select first file by default if none selected
    useMemo(() => {
        if (!selectedFile && fileTree.length > 0) {
            // Find first leaf
            const findFirstFile = (nodes: FileNode[]): FileNode | null => {
                for (const node of nodes) {
                    if (node.type === 'file') return node;
                    if (node.children) {
                        const found = findFirstFile(node.children);
                        if (found) return found;
                    }
                }
                return null;
            };
            const first = findFirstFile(fileTree);
            if (first) setSelectedFile(first);
        }
    }, [fileTree, selectedFile]);

    const handleCopy = () => {
        if (!selectedFile?.artifact) return;

        // Extract content
        let content = '';
        const artContent = selectedFile.artifact.content;
        if (typeof artContent === 'string') content = artContent;
        else if (artContent.markdown) content = artContent.markdown;
        else if (artContent.code) content = artContent.code;
        else content = JSON.stringify(artContent, null, 2);

        navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const renderContent = () => {
        if (!selectedFile || !selectedFile.artifact) {
            return (
                <div className="h-full flex items-center justify-center text-gray-400">
                    Select a file to view code
                </div>
            );
        }

        const { artifact } = selectedFile;
        // Normalize content
        let content = '';
        const artContent = artifact.content || {};

        if (typeof artContent === 'string') content = artContent;
        else if (artContent.markdown) content = artContent.markdown;
        else if (artContent.code) content = artContent.code;
        else if (artContent.json) content = typeof artContent.json === 'string' ? artContent.json : JSON.stringify(artContent.json, null, 2);
        else content = JSON.stringify(artContent, null, 2);

        // If it's pure code, assume it is compatible with markdown code block
        // Or if it's markdown, render as markdown
        const isMarkdown = selectedFile.name.endsWith('.md') || artifact.type === 'api_documentation';

        if (isMarkdown) {
            return (
                <div className="prose prose-sm max-w-none p-6">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {content}
                    </ReactMarkdown>
                </div>
            );
        }

        return (
            <div className="p-4 font-mono text-sm">
                <pre className="whitespace-pre-wrap break-words">
                    <code>{content}</code>
                </pre>
            </div>
        );
    };

    return (
        <div className="flex flex-col h-[600px] border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
            {/* Header / Toolbar */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-400" />
                    <div className="w-3 h-3 rounded-full bg-yellow-400" />
                    <div className="w-3 h-3 rounded-full bg-green-400" />
                    <span className="ml-2 text-sm font-medium text-gray-600">
                        {pkg.title}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleCopy}
                        className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors"
                        title="Copy code"
                    >
                        {copied ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
                    </button>
                    <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors" title="Download">
                        <Download size={16} />
                    </button>
                </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar */}
                <div className="w-64 bg-gray-50 border-r border-gray-200 overflow-y-auto py-2">
                    <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                        Explorer
                    </div>
                    {fileTree.map(node => (
                        <FileTreeNode
                            key={node.id}
                            node={node}
                            level={0}
                            selectedId={selectedFile?.id || null}
                            onSelect={setSelectedFile}
                        />
                    ))}
                    {fileTree.length === 0 && (
                        <div className="px-4 py-2 text-sm text-gray-400 italic">
                            No code artifacts found.
                        </div>
                    )}
                </div>

                {/* Editor Area */}
                <div className="flex-1 overflow-y-auto bg-white">
                    {renderContent()}
                </div>
            </div>
        </div>
    );
};
