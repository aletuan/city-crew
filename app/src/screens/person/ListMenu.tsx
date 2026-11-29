// The ⋯ of one of your own collections' cards on your own page.
//
// A visit's card has had a ⋯ since 26 Nov 2026, with Edit check-in its
// first row; a collection's card had none, so its words could be changed
// only from the collection's page, three presses away (owner, 29 Nov
// 2026 — "trên Trang cá nhân thì bộ sưu tập chưa có …"). Words are for
// reading and Edit is in the ⋯ (`components/EditInvite`), which needs
// there to be one.
//
// Three rows, a visit's three in a collection's words: Edit, Add place,
// and See the collection — the card's own press, named, as "See the
// place" names a visit's. Delete is not here: it is on the collection's
// page, behind its own question, and a card in a column passing under a
// thumb is no place for the row that ends a list of forty places.

import React from 'react';
import PersonSheet from '../../components/PersonSheet';
import type { Collection, FriendProfile } from '../../lib/data';
import { atHandle } from '../../lib/handle';
import { useI18n } from '../../lib/i18n';

export default function ListMenu({ list, title, person, onEdit, onAdd, onOpen, onClose }: {
  /** The collection the menu is about, or null while it is closed. */
  list: Collection | null;
  /** Its name, as the card says it. */
  title: string;
  person: FriendProfile;
  onEdit: (c: Collection) => void;
  onAdd: (c: Collection) => void;
  onOpen: (c: Collection) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const actions = !list ? [] : [{
    key: 'edit',
    icon: 'create-outline' as const,
    title: t('Edit collection', 'Sửa bộ sưu tập', 'コレクションを編集', '编辑合集', '編輯合集'),
    onPress: () => onEdit(list),
  }, {
    key: 'add',
    icon: 'add-circle-outline' as const,
    title: t('Add place', 'Thêm địa điểm', 'スポットを追加', '添加地点', '新增地點'),
    onPress: () => onAdd(list),
  }, {
    key: 'open',
    icon: 'copy-outline' as const,
    title: t('See the collection', 'Xem bộ sưu tập', 'コレクションを見る', '查看合集', '檢視合集'),
    onPress: () => onOpen(list),
  }];
  return (
    <PersonSheet
      visible={list !== null}
      name={person.full_name || atHandle(person.handle)}
      // Which collection the menu is about, as the card names it.
      meta={list ? title : undefined}
      avatarUrl={person.avatar_url || undefined}
      actions={actions}
      onClose={onClose}
    />
  );
}
