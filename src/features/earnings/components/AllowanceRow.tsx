import { memo, type JSX } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing, type StatusTone } from '@/shared/theme';
import { AppText, Badge, Card } from '@/shared/ui';

export interface AllowanceRowProps {
  date: string;
  amount: string;
  status: { label: string; tone: StatusTone };
  detail: string | null;
  testID?: string;
}

/** One day's allowance: the day and amount, its status, then how it was handed over. */
function AllowanceRowView({
  date,
  amount,
  status,
  detail,
  testID,
}: AllowanceRowProps): JSX.Element {
  return (
    <Card
      style={styles.card}
      testID={testID}
      accessibilityLabel={`${date}. ${amount}. ${status.label}.`}
    >
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="listTitle" weight="bold" numberOfLines={1}>
            {amount}
          </AppText>
          <AppText variant="label" weight="regular" color="textSecondary" numberOfLines={1}>
            {date}
          </AppText>
        </View>
        <Badge label={status.label} tone={status.tone} dot />
      </View>
      {detail ? (
        <AppText variant="caption" color="textSecondary" numberOfLines={2} style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
    </Card>
  );
}

/** Memoised for the FlashList. */
export const AllowanceRow = memo(AllowanceRowView);

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, marginRight: spacing.md, gap: spacing.xxs },
  detail: { marginTop: spacing.sm },
});
