"use client";

import { ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function FinancialFlowColumnSelect({
  label,
  value,
  options,
  onChange,
  compact = false,
  showLabel = false,
  contentClassName,
}: {
  label: string;
  value: string;
  options: readonly {
    value: string;
    label: string;
    /** A second, gray line in the list (not in the button). */
    description?: string;
    disabled?: boolean;
  }[];
  onChange: (value: string) => void;
  compact?: boolean;
  /**
   * Show the label in the pill ("Through: Organization category"), so that
   * it reads as a choice and not as a column title (flow diagrams).
   */
  showLabel?: boolean;
  contentClassName?: string;
}) {
  const isEmpty = value === "none";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "inline-flex cursor-pointer items-center rounded-full border border-border bg-secondary text-xs font-medium text-black transition-colors hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue data-[state=open]:bg-gray-200",
            !compact && "min-h-11 xl:min-h-0",
            isEmpty
              ? compact
                ? "size-7 justify-center p-0"
                : "gap-1.5 px-3 xl:size-7 xl:justify-center xl:px-0"
              : "w-max max-w-full gap-1.5 px-2 py-1",
            showLabel &&
              !isEmpty &&
              "border-gray-300 bg-white shadow-xs hover:border-un-blue hover:bg-white data-[state=open]:border-un-blue data-[state=open]:bg-white",
          )}
        >
          {isEmpty ? (
            <>
              <Plus aria-hidden="true" className="size-3.5" />
              {!compact && <span className="xl:hidden">Add column</span>}
            </>
          ) : (
            <>
              <span className="truncate">
                {showLabel && (
                  <span className="font-normal text-gray-600">{label}: </span>
                )}
                {options.find((option) => option.value === value)?.label}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn("size-3.5 shrink-0", showLabel && "text-un-blue")}
              />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={cn("border-gray-300 bg-white text-black", contentClassName)}
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="cursor-pointer py-2 focus:bg-gray-50 focus:text-black data-[state=checked]:bg-gray-100"
            >
              {option.description ? (
                <span className="flex flex-col">
                  <span>{option.label}</span>
                  <span className="text-xs text-gray-600">
                    {option.description}
                  </span>
                </span>
              ) : (
                option.label
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
