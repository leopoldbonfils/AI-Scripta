"use client";

interface UserAvatarProps {
	name?: string | null;
	avatarUrl?: string | null;
	size?: number;
	className?: string;
}

/** Shows the user's avatar image, or their initials when no avatar is set. */
export function UserAvatar({ name, avatarUrl, size = 36, className }: UserAvatarProps) {
	const initials =
		(name || "")
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0]?.toUpperCase())
			.join("") || "?";

	if (avatarUrl) {
		return (
			// eslint-disable-next-line @next/next/no-img-element
			<img
				src={avatarUrl}
				alt={name || "User avatar"}
				className={className}
				style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover" }}
			/>
		);
	}

	return (
		<span
			aria-label={name || "User"}
			className={className}
			style={{
				width: size,
				height: size,
				borderRadius: "50%",
				background: "#f59e0b",
				color: "#ffffff",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				fontWeight: 700,
				fontSize: Math.round(size * 0.38),
				flexShrink: 0,
			}}
		>
			{initials}
		</span>
	);
}
