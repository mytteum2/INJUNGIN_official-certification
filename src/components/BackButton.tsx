"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export default function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const previousRestoration = useRef<ScrollRestoration | null>(null);
  const [backTarget, setBackTarget] = useState<string | null>(null);
  const [backRequested, setBackRequested] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const currentRoute = `${pathname}?${searchParams}`;

  useEffect(() => {
    function updateScrolled() {
      setScrolled(window.scrollY > 0);
    }

    updateScrolled();
    window.addEventListener("scroll", updateScrolled, { passive: true });
    return () => window.removeEventListener("scroll", updateScrolled);
  }, []);

  const goBack = useCallback(() => {
    if (previousRestoration.current !== null) return;
    if (currentRoute !== `${window.location.pathname}?${new URLSearchParams(window.location.search)}`) {
      setBackRequested(true);
      return;
    }
    if (window.history.length <= 1) {
      router.push("/");
      return;
    }
    previousRestoration.current = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    router.back();
  }, [currentRoute, router]);

  useEffect(() => {
    if (backRequested && currentRoute === `${window.location.pathname}?${new URLSearchParams(window.location.search)}`) {
      setBackRequested(false);
      goBack();
    }
  }, [backRequested, currentRoute, goBack]);

  useEffect(() => {
    function onPopState() {
      if (previousRestoration.current !== null) {
        setBackTarget(`${window.location.pathname}?${new URLSearchParams(window.location.search)}`);
      }
    }

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (previousRestoration.current !== null) {
        window.history.scrollRestoration = previousRestoration.current;
      }
    };
  }, []);

  useEffect(() => {
    if (backTarget !== currentRoute || previousRestoration.current === null) return;

    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      if (previousRestoration.current !== null) {
        window.history.scrollRestoration = previousRestoration.current;
        previousRestoration.current = null;
      }
      setBackTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [backTarget, currentRoute]);

  return (
    <>
      {pathname !== "/" && (
        <div className="backwrap">
          <button type="button" className="backbtn" onClick={goBack}>
            ← 뒤로가기
          </button>
        </div>
      )}
      <nav className="floatbar" aria-label="빠른 이동" hidden={!scrolled}>
        {pathname !== "/" && (
          <button type="button" className="backbtn" onClick={goBack}>
            ← 뒤로가기
          </button>
        )}
        <Link href="/" className="brand">인정인<span className="dot">.</span><span className="sub">인테리어정식인증</span></Link>
      </nav>
    </>
  );
}
