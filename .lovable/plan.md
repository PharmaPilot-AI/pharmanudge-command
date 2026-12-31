# Accept decimal product costs

## Confirmed cause

In `src/routes/products.tsx`, the shared Add/Edit product cost input has `type="number"`, `min={0}`, and `inputMode="decimal"`, but no `step`. Native number inputs default to a step of 1, explaining the reported nearest-valid-values message for 177.50. `inputMode` affects the keyboard, not numeric validation. The shared `Input` forwards native attributes unchanged.

The submit handler already uses `Number(form.costPerBaseUnit)` without rounding. Both create and update validation accept `z.number().min(0).optional()`. The product data functions forward the supplied cost without rounding. No database precision has been inspected or will be changed.

## Exact proposed change

Add one attribute to the existing cost input in `src/routes/products.tsx`:

```diff
                 type="number"
                 min={0}
+                step="any"
                 inputMode="decimal"
```

`step="any"` permits fractional costs without imposing a new two-decimal limit. Retain `min={0}`, optional blank input, existing string state, numeric conversion, validation, and stock calculations. This same input serves Add and Edit product, so both receive the fix.

## Validation steps after approval

1. Run the normal typecheck/build check for the one-line change.
2. In the running preview, open Add product as an authorised catalogue manager. Without submitting, check the cost input with `177.50`, `177.12345`, `0.01`, `0`, and `178`: native `checkValidity()` must be true, with no `stepMismatch`. Confirm the typed value is not rounded; existing numeric conversion gives `177.5` and `177.12345` respectively. Losing a trailing zero does not change the numeric value.
3. Check `-0.01`: native validity must be false with `rangeUnderflow`. Check blank input remains valid and optional. Check malformed nonnumeric input cannot become a valid numeric cost.
4. Open Edit product without saving and repeat the decimal validity checks on the shared field.
5. Keep a focused regression test outside `src/routes`, following the project's test setup, for fractional acceptance and negative rejection. Block or stub any mutation calls during browser testing; never click Create or Save against live data.
6. Review the diff: only the input attribute and focused regression coverage may change; no rounding, stock logic, dependencies, database changes, records, secrets, commits, pushes, or deployment actions.

## Scope and verification limits

This is a proposal only. No app code or database has been modified, and no runtime validation has been performed in this inspection. Stored precision is deliberately outside this change; it must not be inferred from TypeScript's number type. Any unrelated preview error that blocks validation will be reported separately, not folded into this fix.
