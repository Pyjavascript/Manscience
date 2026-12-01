import { useEffect, useRef } from "react";
import { FaCheckSquare, FaEyeSlash, FaTrash } from "react-icons/fa";

/** Turns a list's multi-select mode on ("Multi Select") and off ("Done"). */
export const SelectModeButton = ({ selection, disabled, className = "" }) => (
  <button
    type="button"
    onClick={selection.active ? selection.stop : selection.start}
    disabled={disabled}
    className={`px-4 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 disabled:opacity-40 ${
      selection.active
        ? "border-brand bg-brand text-white hover:bg-brand-600"
        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
    } ${className}`}
  >
    <FaCheckSquare size={12} />
    {selection.active ? "Done" : "Multi Select"}
  </button>
);

export const SelectCheckbox = ({ checked, indeterminate = false, onChange, label, disabled }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="w-4 h-4 accent-brand cursor-pointer align-middle disabled:cursor-not-allowed"
    />
  );
};

// Header-row checkbox that selects or clears every visible item
export const SelectAllCheckbox = ({ selection, disabled }) => (
  <SelectCheckbox
    checked={selection.allSelected}
    indeterminate={selection.someSelected}
    onChange={selection.toggleAll}
    disabled={disabled}
    label={selection.allSelected ? "Clear selection" : "Select all"}
  />
);

/**
 * Bar shown in multi-select mode, with clear and delete actions. Pass `onUnpublish` to also offer
 * unpublishing; `unpublishCount` is how many of the selected items are live.
 */
export const BulkActionBar = ({
  selection,
  noun,
  onDelete,
  busy = false,
  onUnpublish,
  unpublishCount = 0,
  unpublishing = false,
  className = "",
}) => {
  if (!selection.active) return null;
  const disabled = busy || unpublishing || selection.count === 0;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 bg-brand-50 border border-brand-100 rounded-2xl px-4 py-3 ${className}`}
    >
      <p className="text-sm font-medium text-brand">
        {selection.count === 0
          ? `Select the ${noun} you want to ${onUnpublish ? "unpublish or delete" : "delete"}.`
          : `${selection.count} selected`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={selection.clear}
          disabled={disabled}
          className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-white transition disabled:opacity-40"
        >
          Clear
        </button>
        {onUnpublish && (
          <button
            type="button"
            onClick={onUnpublish}
            disabled={disabled || unpublishCount === 0}
            title="Takes the selected live items off the website and keeps them as drafts"
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 transition flex items-center gap-2 disabled:opacity-40"
          >
            <FaEyeSlash size={13} />
            {unpublishing ? "Unpublishing..." : `Unpublish ${unpublishCount}`}
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-red-500 hover:bg-red-600 transition flex items-center gap-2 disabled:opacity-40"
        >
          <FaTrash size={11} />
          {busy ? "Deleting..." : `Delete ${selection.count}`}
        </button>
      </div>
    </div>
  );
};
