-- Keep the legacy column for compatibility while retiring the preference.
UPDATE users SET compact_view = false WHERE compact_view = true;
