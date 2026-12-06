"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";
import { LANDING_PATH } from "@/lib/auth/routes";
import { ThemeChoice } from "@/components/layout/ThemeChoice";
import { UsageIndicator } from "@/components/layout/UsageIndicator";

// FRD §3.5 avatar menu: email (read only), usage, theme and "Log out".
export function UserMenu({ email }: { email: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  async function logOut() {
    const error = await signOut();
    if (error) {
      toast.error(error);
      return;
    }
    // FR-05: logging out also clears cached data of this user.
    queryClient.clear();
    router.replace(LANDING_PATH); // PRD AC4
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        // FR-61: 44 px target around the 32 px avatar.
        className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar>
          <AvatarFallback>{email.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
          <UsageIndicator className="px-1.5 pb-1 text-xs text-muted-foreground" />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <ThemeChoice />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={logOut}>
          <LogOutIcon aria-hidden />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
