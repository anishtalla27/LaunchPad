"use client";

import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Calculator, ClipboardList, FlaskConical, Lightbulb, Settings, TrendingUp } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { useTracker } from "@/context/TrackerContext";
import type { JourneyMode } from "@/context/AppStateContext";
import { enqueueProductSave } from "@/lib/supabase/product-repository";
import { LegalFooter } from "@/components/ui/legal-footer";
import { readSavedProducts, writeSavedProducts } from "@/lib/saved-products";
import {
    buildSampleSavedProducts,
    buildSampleTrackerData,
    mergeSampleSavedProducts,
    mergeSampleTrackerData,
} from "@/lib/sample-business";
import logo from "../../../logo.png";

function FloatingPaths({
    position,
    colorClass,
}: {
    position: number;
    colorClass: string;
}) {
    const paths = Array.from({ length: 36 }, (_, i) => ({
        id: i,
        d: `M-${380 - i * 5 * position} -${189 + i * 6}C-${
            380 - i * 5 * position
        } -${189 + i * 6} -${312 - i * 5 * position} ${216 - i * 6} ${
            152 - i * 5 * position
        } ${343 - i * 6}C${616 - i * 5 * position} ${470 - i * 6} ${
            684 - i * 5 * position
        } ${875 - i * 6} ${684 - i * 5 * position} ${875 - i * 6}`,
        width: 1 + i * 0.035,
    }));

    return (
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <svg
                className={`h-full w-full ${colorClass}`}
                viewBox="0 0 696 316"
                fill="none"
                aria-hidden="true"
                focusable="false"
                role="presentation"
            >
                {paths.map((path) => (
                    <motion.path
                        key={path.id}
                        d={path.d}
                        stroke="currentColor"
                        strokeWidth={path.width}
                        strokeOpacity={0.28 + path.id * 0.012}
                        initial={{ pathLength: 0.25, opacity: 0.65 }}
                        animate={{
                            pathLength: 1,
                            opacity: [0.5, 0.9, 0.5],
                            pathOffset: [0, 1, 0],
                        }}
                        transition={{
                            duration: 18 + (path.id % 8),
                            repeat: Number.POSITIVE_INFINITY,
                            ease: "linear",
                        }}
                    />
                ))}
            </svg>
        </div>
    );
}

/** Reusable ambient layer used on the home screen and setup flow pages. */
export function HomeBackgroundAnimation() {
    return (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute -left-16 -top-16 h-72 w-72 rounded-full bg-sky/35 blur-3xl motion-safe:animate-float" />
            <div className="absolute -bottom-20 -right-16 h-72 w-72 rounded-full bg-coral/15 blur-3xl motion-safe:animate-float [animation-delay:2s]" />
            <FloatingPaths position={1} colorClass="text-sky" />
            <FloatingPaths position={-1} colorClass="text-coral" />
        </div>
    );
}

export function BackgroundPaths({ title = "LaunchPad" }: { title?: string }) {
    const words = title.split(" ");
    const navigate = useNavigate();
    const { beginJourney, loadTestProject } = useAppState();
    const { data: trackerData, hydrateData } = useTracker();

    const start = (mode: JourneyMode) => {
        beginJourney(mode);
        navigate("/setup");
    };

    const startTestProject = () => {
        loadTestProject();
        const sampleProducts = buildSampleSavedProducts();
        writeSavedProducts(mergeSampleSavedProducts(readSavedProducts(), sampleProducts));
        sampleProducts.forEach((product) => enqueueProductSave(product));
        hydrateData(mergeSampleTrackerData(trackerData, buildSampleTrackerData()));
        navigate("/tracker?sample=loaded");
    };

    const startSetupSample = () => {
        loadTestProject();
        navigate("/setup/pricing");
    };

    return (
        <div
            className="relative flex min-h-[100dvh] w-full items-start justify-center overflow-hidden pb-10 pt-40 md:items-center md:py-28"
            style={{
                background:
                    "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)",
            }}
        >
            <div className="absolute right-4 top-4 z-20 flex items-center gap-1 rounded-xl border border-sky-soft bg-white p-1.5 shadow-sm sm:right-8 sm:top-6 sm:gap-2">
                <nav className="flex items-center gap-1" aria-label="Account shortcuts">
                    <button type="button" onClick={() => navigate("/tracker?tab=products")} className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 text-xs font-bold text-sky-deep transition hover:bg-aqua focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral" aria-label="My Products">
                        <ClipboardList className="h-4 w-4" /><span className="hidden lg:inline">My Products</span>
                    </button>
                    <button type="button" onClick={() => navigate("/settings", { state: { returnTo: "/", returnLabel: "home" } })} className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 text-xs font-bold text-sky-deep transition hover:bg-aqua focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral" aria-label="Settings">
                        <Settings className="h-4 w-4" /><span className="hidden lg:inline">Settings</span>
                    </button>
                </nav>
                <img src={logo} alt="LaunchPad logo" className="h-9 w-auto sm:h-11" />
            </div>
            <div className="absolute left-4 top-20 z-20 flex items-start gap-2 sm:left-8 sm:top-6">
                <button
                    type="button"
                    onClick={startTestProject}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-coral-dark px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-coral active:scale-[0.98]"
                >
                    <FlaskConical className="h-4 w-4" />
                    Business sample
                </button>
                <button
                    type="button"
                    onClick={startSetupSample}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-soft bg-white px-3 py-2 text-xs font-bold text-sky-deep shadow-sm transition hover:border-coral hover:text-coral-dark active:scale-[0.98]"
                >
                    <Calculator className="h-4 w-4" />
                    Setup sample
                </button>
            </div>
            <HomeBackgroundAnimation />

            <div id="main-content" className="relative z-10 container mx-auto px-4 text-center md:px-6">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 1 }}
                    className="mx-auto max-w-4xl"
                >
                    <h1 className="mb-4 text-6xl font-bold leading-[0.92] tracking-tight text-ink sm:text-7xl md:text-8xl">
                        {words.map((word, wordIndex) => (
                            <span
                                key={wordIndex}
                                className="mr-4 inline-block last:mr-0"
                            >
                                {word.split("").map((letter, letterIndex) => (
                                    <motion.span
                                        key={`${wordIndex}-${letterIndex}`}
                                        initial={{ y: 90, opacity: 0 }}
                                        animate={{ y: 0, opacity: 1 }}
                                        transition={{
                                            delay:
                                                wordIndex * 0.1 +
                                                letterIndex * 0.03,
                                            type: "spring",
                                            stiffness: 150,
                                            damping: 24,
                                        }}
                                        className="inline-block text-ink"
                                    >
                                        {letter}
                                    </motion.span>
                                ))}
                            </span>
                        ))}
                    </h1>

                    <p className="mx-auto mb-8 max-w-2xl text-base text-muted sm:text-lg">
                        Build the numbers behind a new idea or find the smartest next move for a product you already sell.
                    </p>

                    <div className="mx-auto grid max-w-3xl gap-4 text-left md:grid-cols-2">
                        <button
                            type="button"
                            onClick={() => start("create")}
                            className="group rounded-3xl border border-sky-soft bg-white p-6 shadow-[0_18px_40px_rgba(50,50,93,0.13)] transition hover:-translate-y-1 hover:border-coral"
                        >
                            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-aqua text-sky-deep">
                                <Lightbulb className="h-6 w-6" />
                            </span>
                            <span className="block text-xl font-extrabold text-ink">Create a new product</span>
                            <span className="mt-2 block text-sm leading-relaxed text-muted">
                                Turn an idea into a product plan, calculate costs, choose a price, and test it.
                            </span>
                            <span className="mt-5 flex items-center gap-2 text-sm font-bold text-sky-deep">
                                Start creating <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => start("improve")}
                            className="group rounded-3xl border border-coral/40 bg-white p-6 shadow-[0_18px_40px_rgba(50,50,93,0.13)] transition hover:-translate-y-1 hover:border-coral-dark"
                        >
                            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-coral-soft text-coral-dark">
                                <TrendingUp className="h-6 w-6" />
                            </span>
                            <span className="block text-xl font-extrabold text-ink">Improve a current product</span>
                            <span className="mt-2 block text-sm leading-relaxed text-muted">
                                Review what you sell today, identify the problem, rework costs and pricing, and compare improvements.
                            </span>
                            <span className="mt-5 flex items-center gap-2 text-sm font-bold text-coral-dark">
                                Start improving <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                            </span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => navigate("/tracker")}
                        className="launchpad-feature-cta mx-auto mt-5 flex w-full max-w-3xl items-center justify-between gap-4 rounded-3xl bg-white px-5 py-4 text-left transition-all"
                    >
                        <div className="flex items-center gap-4">
                            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border-2 border-sky-soft bg-white text-sky-deep shadow-sm">
                                <ClipboardList className="h-6 w-6" />
                            </span>
                            <span>
                                <span className="launchpad-cta-badge mb-1">Business dashboard</span>
                                <span className="block text-lg font-extrabold text-ink">
                                    Track My Business
                                </span>
                                <span className="mt-1 block text-sm leading-relaxed text-muted">
                                    Manage products, inventory, sales, expenses, and goals in one place.
                                </span>
                            </span>
                        </div>
                        <span className="launchpad-cta-arrow">Open →</span>
                    </button>
                </motion.div>
            </div>
            <LegalFooter className="absolute inset-x-0 bottom-1 z-20 px-4 sm:bottom-2" />
        </div>
    );
}
