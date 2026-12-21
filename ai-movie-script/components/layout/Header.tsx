"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { FiSearch, FiFilm, FiPlusCircle, FiUser, FiLogOut } from "react-icons/fi";
import { useAuth } from "../auth/AuthProvider";
import { UserAvatar } from "./UserAvatar";

function HeaderContent() {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const { user, logout } = useAuth();

	const initialQuery = searchParams ? searchParams.get("search") || "" : "";
	const [query, setQuery] = useState(initialQuery);
	const [showProfile, setShowProfile] = useState(false);
	const profileRef = useRef<HTMLDivElement>(null);

	const displayName = user?.name || "";
	const displayPlan = user?.subscriptionTier
		? `${user.subscriptionTier.charAt(0) + user.subscriptionTier.slice(1).toLowerCase()} Plan`
		: "";

	// Follow the address bar when the search changes elsewhere (e.g. "Reset filters"). While
	// typing on the movie list, the address bar is already ahead of searchParams, so read it there.
	const [syncedQuery, setSyncedQuery] = useState(initialQuery);
	if (initialQuery !== syncedQuery) {
		setSyncedQuery(initialQuery);
		const onList = pathname === "/movies" && window.location.pathname === pathname;
		setQuery(onList ? new URLSearchParams(window.location.search).get("search") || "" : initialQuery);
	}

	useEffect(() => {
		function handleClickOutside(event: MouseEvent) {
			if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
				setShowProfile(false);
			}
		}
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, []);

	// Search filters the movie list. On other pages, Enter jumps to the filtered list.
	const handleSearchChange = (val: string) => {
		setQuery(val);
		if (pathname === "/movies") {
			const params = new URLSearchParams(window.location.search);
			if (val.trim()) params.set("search", val);
			else params.delete("search");
			params.delete("page"); // a new search starts at page 1
			const newUrl = `${pathname}${params.toString() ? `?${params.toString()}` : ""}`;
			window.history.replaceState(null, "", newUrl);
		}
	};

	const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter" && pathname !== "/movies") {
			e.preventDefault();
			router.push(`/movies?search=${encodeURIComponent(query.trim())}`);
		}
	};

	return (
		<header className="app-top-header" role="banner">
			<div className="app-top-header-right">
				<div className="app-header-search">
					<FiSearch className="app-header-search-icon" size={17} />
					<input
						type="text"
						placeholder="Search your movies..."
						value={query}
						onChange={(e) => handleSearchChange(e.target.value)}
						onKeyDown={handleSearchKeyDown}
						className="app-header-search-input"
						aria-label="Search your movies"
					/>
				</div>

				<div className="app-header-popover-anchor" ref={profileRef}>
					<button
						type="button"
						className={`app-header-avatar-btn${showProfile ? " active" : ""}`}
						onClick={() => setShowProfile(!showProfile)}
						aria-label="Account menu"
						aria-expanded={showProfile}
					>
						<UserAvatar name={displayName} avatarUrl={user?.avatar} size={36} className="app-header-avatar-img" />
					</button>

					{showProfile && (
						<div className="app-header-popover app-header-profile-popover">
							<div className="profile-popover-user">
								<UserAvatar name={displayName} avatarUrl={user?.avatar} size={40} className="profile-popover-avatar" />
								<div className="profile-popover-info">
									<strong className="profile-popover-name">{displayName}</strong>
									<span className="profile-popover-plan">{displayPlan}</span>
								</div>
							</div>

							<div className="profile-popover-divider" />

							<nav className="profile-popover-links">
								<Link href="/movies" className="profile-popover-link" onClick={() => setShowProfile(false)}>
									<FiFilm size={15} />
									<span>Movies</span>
								</Link>
								<Link href="/create" className="profile-popover-link" onClick={() => setShowProfile(false)}>
									<FiPlusCircle size={15} />
									<span>New Movie</span>
								</Link>
								<Link href="/account" className="profile-popover-link" onClick={() => setShowProfile(false)}>
									<FiUser size={15} />
									<span>Account</span>
								</Link>

								<div className="profile-popover-divider" />

								<button
									type="button"
									className="profile-popover-link logout"
									onClick={async () => {
										setShowProfile(false);
										await logout();
									}}
									style={{
										width: "100%",
										textAlign: "left",
										background: "none",
										border: "none",
										cursor: "pointer",
										display: "flex",
										alignItems: "center",
										gap: "10px",
										padding: "8px 12px",
									}}
								>
									<FiLogOut size={15} />
									<span>Log out</span>
								</button>
							</nav>
						</div>
					)}
				</div>
			</div>
		</header>
	);
}

export function Header() {
	return (
		<Suspense fallback={<header className="app-top-header" role="banner" />}>
			<HeaderContent />
		</Suspense>
	);
}
