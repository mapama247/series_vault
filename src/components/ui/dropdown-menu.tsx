"use client";
import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * Radix opens a menu on pointerdown, before the browser knows whether a
 * finger is tapping or starting to scroll, so swiping over a menu button
 * opened the menu. On touch and pen the trigger therefore opens on click,
 * which the browser only sends for a tap. Mouse and keyboard are unchanged.
 */
const MenuOpen = React.createContext<{ setOpen: (fn: (open: boolean) => boolean) => void } | null>(null);

function DropdownMenu({ open: openProp, defaultOpen, onOpenChange, ...props }: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Root>) {
  const [inner, setInner] = React.useState(defaultOpen ?? false);
  const open = openProp ?? inner;
  const change = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setInner(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  const ctx = React.useMemo(() => ({ setOpen: (fn: (open: boolean) => boolean) => change(fn(open)) }), [change, open]);
  return (
    <MenuOpen.Provider value={ctx}>
      <DropdownMenuPrimitive.Root open={open} onOpenChange={change} {...props} />
    </MenuOpen.Provider>
  );
}

const DropdownMenuTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Trigger>
>(({ onPointerDown, onClick, ...props }, ref) => {
  const menu = React.useContext(MenuOpen);
  const touch = React.useRef(false);
  return (
    <DropdownMenuPrimitive.Trigger
      ref={ref}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        touch.current = e.pointerType !== "mouse";
        // Radix skips its own handler when this one prevents the default.
        if (touch.current) e.preventDefault();
      }}
      onClick={(e) => {
        onClick?.(e);
        // Opens even if the click's default was prevented: a trigger inside a card
        // link does that to stop the navigation, not the menu.
        if (touch.current) menu?.setOpen((o) => !o);
        touch.current = false;
      }}
      {...props}
    />
  );
});
DropdownMenuTrigger.displayName = "DropdownMenuTrigger";

const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={8}
      className={cn(
        "z-50 min-w-[11rem] overflow-hidden rounded-xl border border-ink/[0.08] bg-popover p-1 text-popover-foreground shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
        className,
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
));
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors focus:bg-ink/[0.07] data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground",
      className,
    )}
    {...props}
  />
));
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

/** A menu row that toggles on and off; the menu stays open so several can be picked. */
const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, onSelect, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    ref={ref}
    onSelect={(e) => {
      e.preventDefault();
      onSelect?.(e);
    }}
    className={cn(
      "group relative flex cursor-pointer select-none items-center gap-2.5 rounded-lg py-2 pl-8 pr-2.5 text-sm outline-none transition-colors focus:bg-ink/[0.07] data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    {...props}
  >
    <span className="absolute left-2.5 grid h-4 w-4 place-items-center rounded border border-ink/25 transition-colors group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary">
      <DropdownMenuPrimitive.ItemIndicator>
        <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.CheckboxItem>
));
DropdownMenuCheckboxItem.displayName = DropdownMenuPrimitive.CheckboxItem.displayName;

const DropdownMenuLabel = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground", className)} {...props} />
);

const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => <DropdownMenuPrimitive.Separator ref={ref} className={cn("-mx-1 my-1 h-px bg-ink/[0.06]", className)} {...props} />);
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

export { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator };
