"use client";

import { useEffect, useRef } from "react";
import { QuoteRequestForm } from "@/components/quote-form/QuoteRequestForm";

interface QuoteModalProps {
  open: boolean;
  sessionKey: number;
  onClose: () => void;
  tenantSlug: string;
  tenantName: string;
  isDemo?: boolean;
  planSummary?: string;
}

export function QuoteModal({
  open,
  sessionKey,
  onClose,
  tenantSlug,
  tenantName,
  isDemo = false,
  planSummary,
}: QuoteModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      data-quote-modal
      aria-labelledby="quote-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="dialog-panel m-auto max-h-[92svh] w-[min(42rem,calc(100%-1.5rem))] overflow-y-auto rounded-3xl bg-linen p-0 text-espresso shadow-2xl"
    >
      <div className="p-5 sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="kicker text-clay">Free In-Home Design Visit</p>
            <h2 id="quote-modal-title" className="mt-1 font-serif text-3xl text-espresso">
              Request your quote
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-quote-modal-close
            className="btn btn-icon-dark shrink-0"
            aria-label="Close quote modal"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {open && (
          <QuoteRequestForm
            key={sessionKey}
            tenantSlug={tenantSlug}
            tenantName={tenantName}
            primaryColor="#231d18"
            isDemo={isDemo}
            planSummary={planSummary}
            embedded
          />
        )}
      </div>
    </dialog>
  );
}
