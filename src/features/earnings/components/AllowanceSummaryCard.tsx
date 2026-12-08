import type { JSX } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme';
import { AppText, Card } from '@/shared/ui';

export interface AllowanceSummaryCardProps {
  /** "LKR 3,000". */
  received: string;
  /** "1 pending", or "None pending". */
  pending: string;
  onPress: () => void;
}

/** Daily allowances on the Earnings overview: what was handed over, what is to come. Opens the list. */
export function AllowanceSummaryCard({
  received,
  pending,
  onPress,
}: AllowanceSummaryCardProps): JSX.Element {
  return (
    <Card
      onPress={onPress}
      chevron
      accessibilityLabel={`Daily allowances. ${received} received. ${pending}.`}
      testID="earnings-allowances"
    >
      <AppText variant="listTitle" weight="bold">
        Daily allowances
      </AppText>
      <View style={styles.row}>
        <AppText variant="body" color="textSecondary" style={styles.label}>
          Received
        </AppText>
        <AppText variant="bodyStrong">{received}</AppText>
      </View>
      <AppText variant="caption" color="textSecondary" style={styles.pending}>
        {pending}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  label: { flex: 1 },
  pending: { marginTop: spacing.xs },
});
