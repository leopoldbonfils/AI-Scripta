"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiFilm, FiPlusCircle, FiUser, FiLogOut } from "react-icons/fi";
import { FaClapperboard } from "react-icons/fa6";
import { useAuth } from "../auth/AuthProvider";
import { UserAvatar } from "./UserAvatar";

/** The whole app has exactly three destinations. Movie writing happens inside a movie. */
const navItems = [
	{ label: "Movies", href: "/movies", icon: FiFilm },
	{ label: "New Movie", href: "/create", icon: FiPlusCircle },
	{ label: "Account", href: "/account", icon: FiUser },
];

export function Sidebar() {
	const pathname = usePathname();
	const { user, logout } = useAuth();

	const displayName = user?.name || "";
	const displayPlan = user?.subscriptionTier
		? `${user.subscriptionTier.charAt(0) + user.subscriptionTier.slice(1).toLowerCase()} Plan`
		: "";

	return (
		<aside className="sidebar">
			<Link className="brand" href="/movies">
				<div className="brand-icon-wrapper">
					<FaClapperboard size={26} color="#fbbf24" />
				</div>
				<span className="brand-title">
					FilmForge <span className="brand-ai">AI</span>
				</span>
			</Link>

			<nav className="sidebar-nav" aria-label="Main navigation">
				{navItems.map(({ label, href, icon: Icon }) => {
					const active = pathname === href || pathname.startsWith(`${href}/`);
					return (
						<Link
							className={`nav-item${active ? " active" : ""}`}
							href={href}
							key={href}
							aria-current={active ? "page" : undefined}
						>
							<span className="nav-icon">
								<Icon size={18} />
							</span>
							<span className="nav-text">{label}</span>
						</Link>
					);
				})}
			</nav>

			<div className="sidebar-bottom">
				{user && (
					<div className="profile">
						<div className="avatar">
							<UserAvatar name={displayName} avatarUrl={user.avatar} size={40} className="avatar-image" />
						</div>
						<div className="profile-copy">
							<strong>{displayName}</strong>
							<span>{displayPlan}</span>
						</div>
					</div>
				)}

				<div className="sidebar-divider" />

				<button className="logout" type="button" onClick={() => logout()} style={{ cursor: "pointer" }}>
					<span className="logout-icon">
						<FiLogOut size={18} />
					</span>
					<span>Log out</span>
				</button>
			</div>
		</aside>
	);
}
