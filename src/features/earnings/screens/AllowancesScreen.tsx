import { FlashList } from '@shopify/flash-list';
import type { JSX } from 'react';
import { RefreshControl, StyleSheet } from 'react-native';

import { colors, spacing } from '@/shared/theme';
import { EmptyState, ErrorState, Header, Loader, Screen, SyncStatusPill } from '@/shared/ui';

import { AllowanceRow } from '../components/AllowanceRow';
import { useAllowancesViewModel, type AllowanceListItem } from '../hooks/useAllowancesViewModel';

function keyExtractor(item: AllowanceListItem): string {
  return item.id;
}

function renderItem({ item }: { item: AllowanceListItem }): JSX.Element {
  return (
    <AllowanceRow
      date={item.date}
      amount={item.amount}
      status={item.status}
      detail={item.detail}
      testID={`allowance-row-${item.id}`}
    />
  );
}

/** Daily allowances, newest first (GET /employee/expenses; not in the designs). */
export default function AllowancesScreen(): JSX.Element {
  const viewModel = useAllowancesViewModel();
  const { syncPill } = viewModel;

  const header = (
    <Header
      title="Daily allowances"
      subtitle="Given by your admin for each working day"
      onBack={viewModel.goBack}
      right={
        <SyncStatusPill
          status={syncPill.status}
          pendingCount={syncPill.pendingCount}
          failedCount={syncPill.failedCount}
          onPress={viewModel.openSyncCenter}
        />
      }
    />
  );

  if (viewModel.state !== 'ready') {
    return (
      <Screen header={header} bottomInset={false}>
        {viewModel.state === 'loading' ? <Loader fullScreen /> : null}
        {viewModel.state === 'waitingForNetwork' ? (
          <EmptyState
            icon="cloud-off"
            title="You're offline"
            body="Your allowances will load when you're back online."
          />
        ) : null}
        {viewModel.state === 'error' ? (
          <ErrorState message={viewModel.loadError?.message} onRetry={viewModel.retry} />
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen header={header} bottomInset={false}>
      <FlashList
        data={viewModel.items}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="inbox"
            title="No allowances yet"
            body="Allowances your admin sets for your working days will appear here."
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={viewModel.isRefreshing}
            onRefresh={viewModel.refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        testID="allowances-list"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
});
