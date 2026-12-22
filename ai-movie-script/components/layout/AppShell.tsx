"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { AuthProvider } from "../auth/AuthProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	const isAuth =
		pathname === "/signup" ||
		pathname === "/login" ||
		pathname === "/signin";
	// Inside a movie the writing workspace uses the full height; search lives on the movie list.
	const isWorkspace = /^\/movies\/[^/]+/.test(pathname ?? "");

	return (
		<AuthProvider>
			{isAuth ? (
				<>{children}</>
			) : (
				<div className="app-layout">
					<Sidebar />
					<main className="app-main">
						{pathname !== "/" && !isWorkspace && <Header />}
						{children}
					</main>
				</div>
			)}
		</AuthProvider>
	);
}
