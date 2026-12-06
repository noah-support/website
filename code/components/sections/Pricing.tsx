"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { COMPANY } from "@/lib/company";
import { useReducedMotion } from "@/lib/useReducedMotion";
import GlassPane from "@/components/GlassPane";

const PLANS = [
  {
    name: "Team",
    price: "€80",
    unit: "per monthly active user",
    terms: "Starting at 50 users · Billed annually",
    audience: "For departments and teams",
    features: [
      "Everything included, no add-ons",
      "Personalised AI opportunities per employee",
      "Results within 24 hours",
    ],
    cta: "Start now",
    href: "https://hub.noah.support/sign-up",
    highlighted: false,
  },
  {
    name: "Enterprise",
    price: "On Request",
    unit: "",
    terms: "Volume pricing available · Billed annually",
    audience: "For organisations going all in on AI",
    features: [
      "Everything included, no add-ons",
      "Continuously updated AI opportunities",
      "Real-world examples from 10,000+ proven cases",
    ],
    cta: "Contact sales",
    href: "/book",
    highlighted: true,
  },
];

export default function Pricing() {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();

  useLayoutEffect(() => {
    if (reducedMotion || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-plan]");
      cards.forEach((card, i) => {
        const fromLeft = i % 2 === 0;
        const side = fromLeft ? -1 : 1;
        gsap.set(card, {
          opacity: 0,
          x: 34 * side,
          y: -200,
          rotate: 18 * side,
          rotateY: 22 * side,
          scale: 0.86,
        });
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: card,
            start: "top 86%",
            toggleActions: "play none none none",
          },
        });
        tl.to(card, {
          opacity: 1,
          y: -46,
          x: -14 * side,
          rotate: -6 * side,
          duration: 0.35,
          ease: "power1.out",
        }).to(card, {
          x: 0,
          y: 0,
          rotate: 0,
          rotateY: 0,
          scale: 1,
          duration: 0.55,
          ease: "power2.out",
        });
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section
      id="pricing"
      ref={sectionRef}
      className="relative flex flex-col items-center justify-center gap-12 px-6 py-28 sm:px-16"
    >
      <div className="max-w-2xl text-center">
        <p className="font-body text-xs uppercase tracking-[0.18em] text-noah-ink-dim">
          Pricing
        </p>
        <h2 className="mt-4 font-display text-4xl tracking-tight sm:text-5xl">
          One price. Everything included.
        </h2>
        <p className="mt-5 font-body text-noah-ink-dim sm:text-lg">
          Simple, transparent pricing. You only pay for people who actually use
          Noah.
        </p>
      </div>
      <div
        className="grid w-full max-w-4xl grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8"
        style={{ perspective: "1400px" }}
      >
        {PLANS.map((plan) => (
          <div data-plan key={plan.name} className="h-full">
            <PricingCard {...plan} />
          </div>
        ))}
      </div>
      <p className="-mt-4 max-w-2xl text-center font-body text-xs text-noah-ink-dim">
        A monthly active user is defined as someone who logs in or interacts
        with the platform for that month.
      </p>
      <a
        href={COMPANY.demoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="font-body text-sm text-noah-ink underline decoration-noah-ink-hairline underline-offset-4 transition-colors hover:text-noah-orange hover:decoration-noah-orange"
      >
        {COMPANY.demoLabel}
      </a>
    </section>
  );
}

function PricingCard({
  name,
  price,
  unit,
  terms,
  audience,
  features,
  cta,
  href,
  highlighted,
}: (typeof PLANS)[number]) {
  return (
    <GlassPane tilt className="flex h-full flex-col p-8 text-left sm:p-9">
      <span className="font-display text-sm text-noah-orange">{name}</span>
      <p className="mt-3 font-display text-3xl tracking-tight text-noah-ink">
        {price}
        <span className="ml-2 font-body text-sm tracking-normal text-noah-ink-dim">
          {unit}
        </span>
      </p>
      <p className="mt-1 font-body text-xs text-noah-ink-dim">{terms}</p>
      <p className="mt-4 font-body text-sm text-noah-ink">{audience}</p>
      <ul className="mt-6 flex flex-col gap-3">
        {features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-3 font-body text-sm leading-relaxed text-noah-ink-dim sm:text-base"
          >
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-noah-orange" />
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-8">
        <Link
          href={href}
          className={
            highlighted
              ? "glass glass-pill glass-orange flex h-12 w-full items-center justify-center text-sm font-medium tracking-[0.01em] text-noah-cream"
              : "glass glass-pill flex h-12 w-full items-center justify-center text-sm font-medium tracking-[0.01em] text-noah-ink transition-colors hover:text-noah-orange"
          }
        >
          {cta}
        </Link>
      </div>
    </GlassPane>
  );
}
