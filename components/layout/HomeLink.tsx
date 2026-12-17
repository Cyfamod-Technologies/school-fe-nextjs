"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { isTeacherUser } from "@/lib/roleChecks";
import { portalHomePath } from "@/lib/portalNavigation";

export function HomeLink() {
  const { user } = useAuth();
  return <Link href={portalHomePath(isTeacherUser(user))}>Home</Link>;
}
