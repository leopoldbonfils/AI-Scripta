"use client";

import { useEffect, useState } from "react";
import { FiLogOut } from "react-icons/fi";
import { useAuth } from "../../components/auth/AuthProvider";
import { UserAvatar } from "../../components/layout/UserAvatar";
import { Notice } from "../../components/ui/Notice";
import { aiService } from "../../services/aiService";
import { errorMessage } from "../../hooks/useProposal";
import { AIQuota } from "../../types/ai";

/** Account: who is signed in, today's AI usage, and log out. */
export default function AccountPage() {
	const { user, logout } = useAuth();
	const [quota, setQuota] = useState<AIQuota | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		aiService
			.getQuota()
			.then(setQuota)
			.catch((err) => setError(errorMessage(err)));
	}, []);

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

				<div className="ff-card ff-stack" style={{ gap: 10 }}>
					<h2 className="ff-h3">AI usage today</h2>
					{error && <Notice type="error">{error}</Notice>}
					{quota ? (
						<>
							<div className="ff-row-between">
								<span>
									{quota.usedToday} of {quota.limit} AI generations used
								</span>
								<span className="ff-small ff-muted">Resets {new Date(quota.resetAt).toLocaleString()}</span>
							</div>
							<div className="ff-progress">
								<span style={{ width: `${Math.min(100, Math.round((quota.usedToday / Math.max(1, quota.limit)) * 100))}%` }} />
							</div>
							<span className="ff-small ff-muted">
								Each AI result counts once, whether you accept it or not. Writing a whole screenplay uses one generation per scene.
							</span>
						</>
					) : (
						!error && <span className="ff-muted">Loading…</span>
					)}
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
