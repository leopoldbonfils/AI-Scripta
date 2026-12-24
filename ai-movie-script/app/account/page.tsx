"use client";

import { FiCreditCard, FiLogOut, FiShield, FiUser } from "react-icons/fi";
import { useAuth } from "../../components/auth/AuthProvider";
import { UserAvatar } from "../../components/layout/UserAvatar";

export default function AccountPage() {
	const { user, logout } = useAuth();
	const plan = user?.subscriptionTier
		? user.subscriptionTier.charAt(0) + user.subscriptionTier.slice(1).toLowerCase()
		: "—";
	const memberSince = user?.createdAt && Number.isFinite(Date.parse(user.createdAt))
		? new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(user.createdAt))
		: "—";
	const accountType = user ? (user.role === "ADMIN" ? "Administrator" : "Member") : "—";

	return (
		<div className="account-page">
			<header className="account-header">
				<p className="account-eyebrow">ACCOUNT</p>
				<h1>Account</h1>
				<p>View your profile, membership, and account access.</p>
			</header>

			<section className="account-overview" aria-labelledby="account-overview-title">
				<div className="account-overview-main">
					<div className="account-avatar">
						<UserAvatar name={user?.name} avatarUrl={user?.avatar} size={72} />
					</div>
					<div className="account-identity">
						<p className="account-section-label">Signed in to Scripta</p>
						<h2 id="account-overview-title">{user?.name || "Your account"}</h2>
						<p>{user?.email || "—"}</p>
					</div>
					<span className="account-plan-badge">
						<FiCreditCard size={15} /> {plan} plan
					</span>
				</div>
				<div className="account-overview-meta">
					<div>
						<span>Member since</span>
						<strong>{memberSince}</strong>
					</div>
					<div>
						<span>Account type</span>
						<strong>{accountType}</strong>
					</div>
				</div>
			</section>

			<div className="account-grid">
				<section className="account-card" aria-labelledby="account-profile-title">
					<div className="account-card-heading">
						<span className="account-icon"><FiUser size={18} /></span>
						<div>
							<h2 id="account-profile-title">Profile information</h2>
							<p>Your details associated with this Scripta account.</p>
						</div>
					</div>
					<dl className="account-details">
						<div>
							<dt>Name</dt>
							<dd>{user?.name || "—"}</dd>
						</div>
						<div>
							<dt>Email address</dt>
							<dd>{user?.email || "—"}</dd>
						</div>
					</dl>
				</section>

				<section className="account-card" aria-labelledby="account-plan-title">
					<div className="account-card-heading">
						<span className="account-icon"><FiCreditCard size={18} /></span>
						<div>
							<h2 id="account-plan-title">Membership</h2>
							<p>Your current Scripta plan.</p>
						</div>
					</div>
					<div className="account-membership">
						<strong>{plan}</strong>
						<span>Plan</span>
					</div>
				</section>
			</div>

			<section className="account-security" aria-labelledby="account-security-title">
				<span className="account-icon account-security-icon"><FiShield size={18} /></span>
				<div className="account-security-copy">
					<h2 id="account-security-title">Account access</h2>
					<p>Sign out to end your Scripta session on this device.</p>
				</div>
				<button type="button" className="ff-btn ff-btn-secondary account-logout" onClick={() => void logout()}>
					<FiLogOut size={16} /> Sign out
				</button>
			</section>
		</div>
	);
}
