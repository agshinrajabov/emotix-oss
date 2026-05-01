
import React, { useState } from 'react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import {
    ChevronLeft,
    ChevronRight,
    Layout,
    Mic,
    Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface PresentationProductViewProps {
    package: TaskDeliveryPackage;
}

interface Slide {
    title: string;
    layout: 'title' | 'content' | 'comparison' | 'image' | 'closing' | 'two-column';
    content: string[] | string; // Can be array of bullets or string
    speakerNotes?: string;
    visualDescription?: string;
}


export const PresentationProductView: React.FC<PresentationProductViewProps> = ({ package: pkg }) => {
    const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
    const [showNotes, setShowNotes] = useState(false);

    // Find the primary slide deck artifact
    const slideArtifact = pkg.artifacts.find(a =>
        a.type === 'slide_deck' ||
        a.type === 'presentation' ||
        (a.type === 'other' && a.title.toLowerCase().includes('presentation'))
    );

    const slides: Slide[] = slideArtifact?.content?.slides || [];

    if (!slideArtifact || slides.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-64 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                <Layout size={48} className="text-gray-300 mb-4" />
                <p className="text-gray-500 font-medium">No presentation slides found in this product.</p>
                <p className="text-sm text-gray-400 mt-2">Checking artifact type: {pkg.productType}</p>
            </div>
        );
    }

    const currentSlide = slides[currentSlideIndex];
    const totalSlides = slides.length;

    const nextSlide = () => {
        if (currentSlideIndex < totalSlides - 1) {
            setCurrentSlideIndex(prev => prev + 1);
        }
    };

    const prevSlide = () => {
        if (currentSlideIndex > 0) {
            setCurrentSlideIndex(prev => prev - 1);
        }
    };

    // Keyboard navigation
    React.useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') nextSlide();
            if (e.key === 'ArrowLeft') prevSlide();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [currentSlideIndex, totalSlides]);

    const renderSlideContent = (slide: Slide) => {
        // Normalize content to array
        const bullets = Array.isArray(slide.content)
            ? slide.content
            : typeof slide.content === 'string'
                ? slide.content.split('\n').filter(Boolean)
                : [];

        switch (slide.layout) {
            case 'title':
                return (
                    <div className="flex flex-col items-center justify-center h-full text-center p-12 bg-gradient-to-br from-indigo-900 to-indigo-800 text-white rounded-lg">
                        <h1 className="text-5xl font-bold mb-6 leading-tight">{slide.title}</h1>
                        <div className="text-xl text-indigo-200 space-y-2">
                            {bullets.map((line, i) => <p key={i}>{line}</p>)}
                        </div>
                        <div className="mt-12 text-sm text-indigo-300 uppercase tracking-widest opacity-70">
                            {new Date(pkg.createdAt).toLocaleDateString()}
                        </div>
                    </div>
                );

            case 'closing':
                return (
                    <div className="flex flex-col items-center justify-center h-full text-center p-12 bg-indigo-900 text-white rounded-lg">
                        <h1 className="text-4xl font-bold mb-8">{slide.title}</h1>
                        <div className="text-lg text-indigo-200">
                            {bullets.map((line, i) => <p key={i} className="mb-2">{line}</p>)}
                        </div>
                    </div>
                );

            case 'comparison':
                return (
                    <div className="h-full p-12 bg-white rounded-lg shadow-sm">
                        <h2 className="text-3xl font-bold text-gray-900 mb-8 border-b pb-4">{slide.title}</h2>
                        <div className="grid grid-cols-2 gap-8 h-[calc(100%-80px)]">
                            <div className="bg-gray-50 p-6 rounded-lg border border-gray-100">
                                <h3 className="font-semibold text-gray-700 mb-4 uppercase text-sm tracking-wider">Option A / Current</h3>
                                <ul className="space-y-3">
                                    {bullets.slice(0, Math.ceil(bullets.length / 2)).map((b, i) => (
                                        <li key={i} className="flex items-start gap-2 text-gray-600">
                                            <span className="text-indigo-500 mt-1.5">•</span>
                                            <span>{b}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <div className="bg-indigo-50 p-6 rounded-lg border border-indigo-100">
                                <h3 className="font-semibold text-indigo-800 mb-4 uppercase text-sm tracking-wider">Option B / Proposed</h3>
                                <ul className="space-y-3">
                                    {bullets.slice(Math.ceil(bullets.length / 2)).map((b, i) => (
                                        <li key={i} className="flex items-start gap-2 text-gray-700">
                                            <span className="text-indigo-600 mt-1.5 font-bold">✓</span>
                                            <span>{b}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </div>
                );

            case 'image':
                return (
                    <div className="h-full p-12 bg-white rounded-lg shadow-sm flex flex-col">
                        <h2 className="text-3xl font-bold text-gray-900 mb-6">{slide.title}</h2>
                        <div className="flex-1 bg-gray-100 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300 relative overflow-hidden group">
                            {/* Placeholder for actual image if we had one, for now utilizing logic */}
                            <div className="text-center p-6">
                                <ImageIcon size={48} className="mx-auto text-gray-400 mb-3" />
                                <p className="text-gray-500 font-medium">Visual Content Placeholder</p>
                                <p className="text-sm text-gray-400 px-8 mt-2">{slide.visualDescription || "No visual description provided."}</p>
                            </div>

                            {/* Overlay content if any */}
                            {bullets.length > 0 && (
                                <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white p-6 backdrop-blur-sm transform translate-y-full group-hover:translate-y-0 transition-transform">
                                    <ul className="list-disc pl-5 space-y-1">
                                        {bullets.map((b, i) => <li key={i}>{b}</li>)}
                                    </ul>
                                </div>
                            )}
                        </div>
                    </div>
                );

            case 'content':
            default:
                return (
                    <div className="h-full p-12 bg-white rounded-lg shadow-sm flex flex-col">
                        <div className="flex items-center justify-between mb-8 border-b pb-4">
                            <h2 className="text-3xl font-bold text-gray-900">{slide.title}</h2>
                            <div className="h-2 w-24 bg-indigo-500 rounded-full" />
                        </div>
                        <div className="flex-1">
                            <ul className="space-y-4">
                                {bullets.map((line, i) => (
                                    <motion.li
                                        key={i}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: i * 0.1 }}
                                        className="flex items-start gap-3 text-lg text-gray-700"
                                    >
                                        <span className="h-2 w-2 bg-indigo-400 rounded-full mt-2.5 flex-shrink-0" />
                                        <span className="leading-relaxed">{line}</span>
                                    </motion.li>
                                ))}
                            </ul>
                        </div>
                        {/* Footer with logo placeholder */}
                        <div className="flex justify-between items-end mt-8 pt-4 border-t border-gray-100">
                            <span className="text-sm text-gray-400">confidential</span>
                            <div className="text-indigo-600 font-bold opacity-30">EMOTIX AI</div>
                        </div>
                    </div>
                );
        }
    };

    return (
        <div className="flex flex-col gap-4 h-[700px]">
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-3 bg-white border border-gray-200 rounded-lg shadow-sm">
                <div className="flex items-center gap-4">
                    <span className="font-semibold text-gray-700">{pkg.title}</span>
                    <span className="px-2 py-0.5 bg-gray-100 text-xs font-medium text-gray-500 rounded-full">
                        Slide {currentSlideIndex + 1} / {totalSlides}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setShowNotes(!showNotes)}
                        className={`p - 2 rounded - md transition - colors ${showNotes ? 'bg-indigo-50 text-indigo-600' : 'hover:bg-gray-100 text-gray-500'} `}
                        title="Speaker Notes"
                    >
                        <Mic size={18} />
                    </button>
                    <div className="h-6 w-px bg-gray-200 mx-2" />
                    <button
                        onClick={prevSlide}
                        disabled={currentSlideIndex === 0}
                        className="p-2 hover:bg-gray-100 rounded-md disabled:opacity-30 transition-colors"
                    >
                        <ChevronLeft size={20} />
                    </button>
                    <button
                        onClick={nextSlide}
                        disabled={currentSlideIndex === totalSlides - 1}
                        className="p-2 hover:bg-gray-100 rounded-md disabled:opacity-30 transition-colors"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>
            </div>

            {/* Main Slide Area */}
            <div className="flex-1 flex gap-4 min-h-0">
                {/* Slide Stage */}
                <div className="flex-1 bg-gray-100 rounded-lg p-8 flex flex-col justify-center items-center overflow-hidden relative border border-gray-200">
                    <div className="aspect-video w-full max-w-5xl bg-white shadow-2xl rounded-lg overflow-hidden relative">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={currentSlideIndex}
                                initial={{ opacity: 0, scale: 0.98 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 1.02 }}
                                transition={{ duration: 0.2 }}
                                className="h-full w-full"
                            >
                                {renderSlideContent(currentSlide)}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>

                {/* Speaker Notes Sidebar */}
                {showNotes && (
                    <motion.div
                        initial={{ width: 0, opacity: 0 }}
                        animate={{ width: 300, opacity: 1 }}
                        exit={{ width: 0, opacity: 0 }}
                        className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 overflow-y-auto shadow-sm flex flex-col"
                    >
                        <div className="flex items-center gap-2 text-yellow-700 font-semibold mb-3 pb-2 border-b border-yellow-200">
                            <Mic size={16} />
                            Speaker Notes
                        </div>
                        <div className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap font-medium">
                            {currentSlide.speakerNotes || "No speaker notes for this slide."}
                        </div>
                        {currentSlide.visualDescription && (
                            <div className="mt-6 pt-4 border-t border-yellow-200">
                                <div className="text-xs uppercase font-bold text-yellow-600 mb-1">Visual Direction</div>
                                <div className="text-xs text-gray-500 italic">
                                    {currentSlide.visualDescription}
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}
            </div>

            {/* Thumbnails Strip */}
            <div className="h-24 bg-white border border-gray-200 rounded-lg p-2 flex gap-2 overflow-x-auto items-center">
                {slides.map((slide, idx) => (
                    <button
                        key={idx}
                        onClick={() => setCurrentSlideIndex(idx)}
                        className={`
                            flex-shrink-0 h-full aspect-video rounded border-2 transition-all relative group
                            ${currentSlideIndex === idx ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-gray-200 hover:border-gray-300'}
                        `}
                    >
                        <div className="w-full h-full bg-gray-50 flex items-center justify-center overflow-hidden">
                            <div className="p-1 text-[6px] text-center text-gray-400 leading-tight">
                                {slide.title}
                            </div>
                        </div>
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors" />
                        <div className="absolute bottom-1 right-1 bg-black/50 text-white text-[8px] px-1 rounded">
                            {idx + 1}
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
};
