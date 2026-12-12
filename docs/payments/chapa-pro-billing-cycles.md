# Chapa Pro billing cycles

Monthly Pro remains the default. Existing historical annual price records are not automatically offered for purchase after migration.

To publish an annual offer, go to Admin → Plans → Pro → Prices. Add a positive ETB price with a one-year billing period (or exactly twelve months) and save it. Then select **Publish annual price** for the intended candidate and choose **Update plan** to publish it. The amount entered is the **full amount payable for the year**, not a monthly equivalent. Saving or editing an unpublished annual candidate does not select it automatically. Editing the currently published annual price retains its published selection when the updated price is valid. The application retains the selected annual price ID; historical records are not accepted for new checkout. No annual price or discount is seeded automatically.

The pricing page and homepage display the monthly/annual switch only when both supported prices are available. The discount is computed from the actual configured monthly and annual totals. New payments use the selected price ID, and verification uses the recorded payment snapshot. Billing history uses the current published price for the subscriber's selected renewal period.

Before production acceptance:
- Check that the intended monthly and annual ETB price IDs and amounts are correct.
- Verify both selections on desktop and mobile in light and dark mode, including reduced motion.
- In Chapa TEST, initialize both periods with separate test accounts, verify the full amount and transaction reference, and confirm the resulting expiry/renewal dates.
- Confirm an older price and a second different checkout while another payment is pending are rejected.
- Do not perform a live payment or publish a new price solely to test the UI.
