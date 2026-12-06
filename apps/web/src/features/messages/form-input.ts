/**
 * The settings form sends ticked boxes as "true" (with a hidden "false" first); what the schema
 * reads is the same in the browser and in the server action.
 */
export function settingsInput(values: Record<string, string>) {
  return {
    remindersOn: values.remindersOn ?? 'false',
    language: values.language,
    sendHour: values.sendHour,
    feeDaysBefore: values.feeDaysBefore ?? '',
    feeDaysAfter: values.feeDaysAfter ?? '',
    expiryDaysBefore: values.expiryDaysBefore ?? '',
    welcomeOn: values.welcomeOn ?? 'false',
    receiptOn: values.receiptOn ?? 'false',
  };
}
