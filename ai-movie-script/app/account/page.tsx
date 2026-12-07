"use client";

import { FiLogOut } from "react-icons/fi";
import { useAuth } from "../../components/auth/AuthProvider";
import { UserAvatar } from "../../components/layout/UserAvatar";

/** Account: who is signed in, and log out. */
export default function AccountPage() {
	const { user, logout } = useAuth();
	const plan = user?.subscriptionTier ? user.subscriptionTier.charAt(0) + user.subscriptionTier.slice(1).toLowerCase() : "";

	return (
		<div className="ff-page" style={{ maxWidth: 760, paddingTop: 24 }}>
			<div className="ff-stack">
				<h1 className="ff-movie-title">Account</h1>

				<div className="ff-card ff-row" style={{ gap: 16 }}>
					<UserAvatar name={user?.name} avatarUrl={user?.avatar} size={56} />
					<div className="ff-stack" style={{ gap: 2 }}>
						<strong style={{ fontSize: 16 }}>{user?.name}</strong>
						<span className="ff-muted">{user?.email}</span>
						<span className="ff-small ff-muted">
							{plan && `${plan} plan`}
							{user?.createdAt && ` · Member since ${new Date(user.createdAt).toLocaleDateString()}`}
						</span>
					</div>
				</div>

				<div>
					<button type="button" className="ff-btn ff-btn-secondary" onClick={() => logout()}>
						<FiLogOut /> Log out
					</button>
				</div>
			</div>
		</div>
	);
}
