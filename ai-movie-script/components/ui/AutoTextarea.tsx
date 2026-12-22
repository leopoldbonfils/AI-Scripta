"use client";

import { forwardRef, TextareaHTMLAttributes, useImperativeHandle, useLayoutEffect, useRef } from "react";

/**
 * A textarea that grows with its text, so long writing reads like a document instead of
 * scrolling inside a small box. `minRows` sets the empty height.
 */
export const AutoTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { minRows?: number }>(
	function AutoTextarea({ minRows = 3, value, style, ...props }, ref) {
		const inner = useRef<HTMLTextAreaElement>(null);
		useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);

		useLayoutEffect(() => {
			const el = inner.current;
			if (!el) return;
			el.style.height = "auto";
			el.style.height = `${el.scrollHeight + 2}px`;
		}, [value]);

		return <textarea ref={inner} rows={minRows} value={value} style={{ overflow: "hidden", resize: "none", ...style }} {...props} />;
	}
);
