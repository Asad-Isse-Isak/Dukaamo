import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { brand, radii, spacing } from '@dukaamo/design-tokens';
import { translate, type Locale } from '@dukaamo/shared';
import { useTheme } from '../lib/theme';

export type MobileButtonTone = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
export type MobileIconName = keyof typeof Ionicons.glyphMap;

export function MobileLogo({
  inverted = true,
  showTagline = true,
}: {
  inverted?: boolean;
  showTagline?: boolean;
}) {
  const { theme } = useTheme();
  const bagColor = inverted ? theme.white : theme.primary;
  const innerColor = inverted ? theme.primary : theme.white;
  const titleColor = inverted ? theme.white : theme.primary;
  const tagColor = inverted ? theme.mintBorder : theme.textMuted;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        <View style={{ gap: 3, alignItems: 'flex-end' }}>
          <View style={{ width: 8, height: 3, borderRadius: 2, backgroundColor: theme.accent }} />
          <View style={{ width: 6, height: 3, borderRadius: 2, backgroundColor: theme.accent }} />
          <View style={{ width: 8, height: 3, borderRadius: 2, backgroundColor: theme.accent }} />
        </View>
        <View style={{ alignItems: 'center' }}>
          <View
            style={{
              width: 14,
              height: 6,
              borderTopLeftRadius: 7,
              borderTopRightRadius: 7,
              borderWidth: 2.5,
              borderBottomWidth: 0,
              borderColor: bagColor,
              marginBottom: -1,
            }}
          />
          <View
            style={{
              width: 26,
              height: 24,
              borderRadius: 6,
              backgroundColor: bagColor,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: innerColor, fontSize: 15, fontWeight: '900', lineHeight: 17 }}>D</Text>
          </View>
        </View>
      </View>
      <View>
        <Text style={{ color: titleColor, fontSize: 19, fontWeight: '800', letterSpacing: -0.5 }}>
          {brand.name}
        </Text>
        {showTagline ? (
          <Text style={{ color: tagColor, fontSize: 11, fontWeight: '500' }}>{brand.taglineEn}</Text>
        ) : null}
      </View>
    </View>
  );
}

export function MobileButton({
  label,
  onPress,
  tone = 'primary',
  disabled = false,
  icon,
}: {
  label: string;
  onPress?: () => void;
  tone?: MobileButtonTone;
  disabled?: boolean;
  icon?: MobileIconName;
}) {
  const { theme } = useTheme();
  const bg = disabled
    ? theme.disabled
    : tone === 'primary'
      ? theme.primary
      : tone === 'accent'
        ? theme.accent
        : tone === 'danger'
          ? theme.error
          : tone === 'secondary'
            ? theme.surface
            : 'transparent';

  const textColor =
    tone === 'secondary' || tone === 'ghost'
      ? disabled
        ? theme.white
        : theme.primary
      : theme.white;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={{
        backgroundColor: bg,
        borderRadius: radii.md,
        borderWidth: tone === 'secondary' ? 1 : 0,
        borderColor: theme.border,
        minHeight: 44,
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing.md,
      }}
    >
      {icon ? <Ionicons name={icon} size={16} color={textColor} /> : null}
      <Text style={{ color: textColor, fontWeight: '700', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function MobileTextField({
  label,
  value,
  onChangeText,
  placeholder,
  helperText,
  error,
  editable = true,
  secureTextEntry = false,
  autoCapitalize,
  keyboardType,
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  error?: string;
  editable?: boolean;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad';
}) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>{label}</Text>
      <TextInput
        value={value}
        editable={editable}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        style={{
          minHeight: 44,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: error ? theme.danger : theme.border,
          backgroundColor: !editable ? theme.surfaceMuted : error ? theme.dangerSurface : theme.surface,
          paddingHorizontal: 14,
          color: !editable ? theme.textMuted : theme.text,
        }}
      />
      {error ? (
        <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '500' }}>{error}</Text>
      ) : helperText ? (
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{helperText}</Text>
      ) : null}
    </View>
  );
}

export function MobileSelectField({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const currentLabel = options.find((opt) => opt.value === value)?.label ?? value;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: error ? theme.danger : theme.border,
          backgroundColor: theme.surface,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ color: theme.text, fontSize: 14 }}>{currentLabel}</Text>
        <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
      </Pressable>
      {error ? <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '500' }}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', padding: 24 }}
        >
          <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, padding: 16, gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginBottom: 4 }}>{label}</Text>
            {options.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  minHeight: 44,
                  borderRadius: radii.sm,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: opt.value === value ? theme.surfaceMuted : theme.surface,
                }}
              >
                <Text style={{ color: opt.value === value ? theme.primary : theme.text, fontWeight: '600' }}>
                  {opt.label}
                </Text>
                {opt.value === value ? <Ionicons name="checkmark" size={18} color={theme.primary} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

export function MobileDateField({
  label,
  value,
  onChangeText,
  placeholder = 'YYYY-MM-DD',
  error,
}: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  error?: string;
}) {
  return (
    <MobileTextField
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      error={error}
      helperText="Format: YYYY-MM-DD"
    />
  );
}

export function MobileUploadField({
  label,
  helperText = 'PNG, JPG or WebP',
  selectedLabel,
  onPress,
}: {
  label: string;
  helperText?: string;
  selectedLabel?: string;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>{label}</Text>
      <Pressable
        onPress={onPress}
        style={{
          minHeight: 48,
          borderRadius: radii.md,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: theme.border,
          backgroundColor: theme.background,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Ionicons name="cloud-upload-outline" size={18} color={theme.primary} />
        <Text style={{ color: selectedLabel ? theme.text : theme.textMuted, fontSize: 13, fontWeight: '500' }}>
          {selectedLabel ?? helperText}
        </Text>
      </Pressable>
    </View>
  );
}

export function MobileSearch({
  placeholder,
  value,
  onChangeText,
  onSubmit,
}: {
  placeholder: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmit?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.surface,
        borderRadius: radii.md,
        borderWidth: 1,
        borderColor: theme.border,
        minHeight: 44,
        paddingLeft: 14,
        paddingRight: 4,
      }}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        placeholder={placeholder}
        placeholderTextColor={theme.disabled}
        style={{ flex: 1, color: theme.text, fontSize: 14 }}
      />
      <Pressable
        onPress={onSubmit}
        accessibilityLabel="Search"
        style={{
          width: 36,
          height: 36,
          borderRadius: radii.sm,
          backgroundColor: theme.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="search" size={18} color={theme.white} />
      </Pressable>
    </View>
  );
}

export function MobileDiscountBadge({ percent }: { percent: number }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.accent,
        borderRadius: radii.pill,
        paddingHorizontal: 8,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: theme.white, fontSize: 11, fontWeight: '700' }}>-{percent}%</Text>
    </View>
  );
}

export function MobileChannelBadge({
  channel,
  locale = 'en',
}: {
  channel: 'retail' | 'wholesale';
  locale?: Locale;
}) {
  const { theme } = useTheme();
  const label = channel === 'retail' ? translate(locale, 'retail') : translate(locale, 'wholesale');
  return (
    <View
      style={{
        backgroundColor: channel === 'retail' ? theme.softMint : theme.surfaceMuted,
        borderRadius: radii.pill,
        paddingHorizontal: 8,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function MobileSponsoredBadge({ locale = 'en' }: { locale?: Locale }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.softMint,
        borderColor: theme.mintBorder,
        borderWidth: 1,
        borderRadius: radii.pill,
        paddingHorizontal: 8,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
        {locale === 'so' ? translate('so', 'sponsoredSo') : translate('en', 'sponsored')}
      </Text>
    </View>
  );
}

export function MobileVerifiedBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.softMint,
        borderColor: theme.mintBorder,
        borderWidth: 1,
        borderRadius: radii.pill,
        paddingHorizontal: 8,
        paddingVertical: 4,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name="checkmark-circle" size={13} color={theme.primary} />
      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function MobileRating({ value, count }: { value: number; count?: number }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name="star" size={14} color="#F59E0B" />
      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
        {value.toFixed(1)}
      </Text>
      {typeof count === 'number' ? (
        <Text style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>({count})</Text>
      ) : null}
    </View>
  );
}

export function MobilePriceDisplay({
  price,
  compareAt,
}: {
  price: string;
  compareAt?: string;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
      <Text
        style={{
          color: theme.text,
          fontWeight: '800',
          fontSize: 16,
          fontVariant: ['tabular-nums'],
        }}
      >
        {price}
      </Text>
      {compareAt ? (
        <Text
          style={{
            color: theme.textMuted,
            fontSize: 12,
            textDecorationLine: 'line-through',
            fontVariant: ['tabular-nums'],
          }}
        >
          {compareAt}
        </Text>
      ) : null}
    </View>
  );
}

export function MobileCategoryCard({
  label,
  icon = 'grid-outline',
  onPress,
}: {
  label: string;
  icon?: MobileIconName;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', gap: 6, width: 78 }}>
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: radii.lg,
          backgroundColor: theme.softMint,
          borderWidth: 1,
          borderColor: theme.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={24} color={theme.primary} />
      </View>
      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MobileProductCard({
  title,
  imageUrl,
  price,
  compareAt,
  discountPercent,
  channel = 'retail',
  rating,
  reviewCount,
  sponsored = false,
  locale = 'en',
  onPress,
  onAddToCart,
}: {
  title: string;
  imageUrl?: string;
  price: string;
  compareAt?: string;
  discountPercent?: number;
  channel?: 'retail' | 'wholesale';
  rating?: number;
  reviewCount?: number;
  sponsored?: boolean;
  locale?: Locale;
  onPress?: () => void;
  onAddToCart?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 12,
        gap: 8,
      }}
    >
      <View
        style={{
          height: 112,
          borderRadius: radii.md,
          backgroundColor: theme.softMint,
          overflow: 'hidden',
        }}
      >
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="image-outline" size={28} color={theme.textMuted} />
          </View>
        )}
        <View
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            right: 8,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
          }}
        >
          {sponsored ? <MobileSponsoredBadge locale={locale} /> : <View />}
          {typeof discountPercent === 'number' ? <MobileDiscountBadge percent={discountPercent} /> : null}
        </View>
      </View>
      <Text
        style={{ color: theme.text, fontWeight: '700', fontSize: 15, lineHeight: 19, minHeight: 38 }}
        numberOfLines={2}
      >
        {title}
      </Text>
      <MobilePriceDisplay price={price} compareAt={compareAt} />
      <MobileChannelBadge channel={channel} locale={locale} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {typeof rating === 'number' ? <MobileRating value={rating} count={reviewCount} /> : <View />}
        <Pressable
          onPress={onAddToCart}
          accessibilityLabel={`Add ${title}`}
          style={{
            width: 36,
            height: 36,
            borderRadius: radii.sm,
            backgroundColor: theme.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="cart-outline" size={18} color={theme.white} />
        </Pressable>
      </View>
    </Pressable>
  );
}

export function MobileShopCard({
  name,
  logoUrl,
  category,
  city,
  verifiedLabel,
  rating,
  onPress,
}: {
  name: string;
  logoUrl?: string;
  category: string;
  city?: string;
  verifiedLabel?: string;
  rating?: number;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 14,
        gap: 8,
        minHeight: 170,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radii.md,
            backgroundColor: theme.primary,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {logoUrl ? (
            <Image source={{ uri: logoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <Ionicons name="storefront-outline" size={20} color={theme.white} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>
            {name}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>{category}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {verifiedLabel ? <MobileVerifiedBadge label={verifiedLabel} /> : null}
        {typeof rating === 'number' ? <MobileRating value={rating} /> : null}
      </View>
      {city ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="location-outline" size={13} color={theme.textMuted} />
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>{city}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function MobileRestaurantCard({
  name,
  imageUrl,
  area,
  rating,
  onPress,
}: {
  name: string;
  imageUrl?: string;
  area: string;
  rating?: number;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 14,
        gap: 8,
        minHeight: 170,
        justifyContent: 'space-between',
      }}
    >
      <View
        style={{
          height: 76,
          borderRadius: radii.md,
          backgroundColor: theme.primary,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <Ionicons name="restaurant-outline" size={26} color={theme.white} />
        )}
      </View>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>
        {name}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>{area}</Text>
        {typeof rating === 'number' ? <MobileRating value={rating} /> : null}
      </View>
    </Pressable>
  );
}

export function MobileKpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 14,
        gap: 4,
      }}
    >
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '500' }}>{label}</Text>
      <Text style={{ color: theme.text, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      {hint ? <Text style={{ color: theme.disabled, fontSize: 11 }}>{hint}</Text> : null}
    </View>
  );
}

export function MobileBottomNav({
  items,
}: {
  items: { label: string; icon?: MobileIconName; active?: boolean; badge?: number; onPress?: () => void }[];
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        paddingVertical: 8,
        paddingHorizontal: 4,
      }}
    >
      {items.map((item) => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 }}
        >
          <View style={{ position: 'relative' }}>
            {item.icon ? (
              <Ionicons
                name={item.icon}
                size={20}
                color={item.active ? theme.primary : theme.textMuted}
              />
            ) : null}
            {typeof item.badge === 'number' && item.badge > 0 ? (
              <View
                style={{
                  position: 'absolute',
                  top: -4,
                  right: -8,
                  minWidth: 16,
                  height: 16,
                  borderRadius: 999,
                  backgroundColor: theme.error,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 3,
                }}
              >
                <Text style={{ color: theme.white, fontSize: 10, fontWeight: '700' }}>{item.badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={{ color: item.active ? theme.primary : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function MobileBreadcrumbs({ items }: { items: { label: string }[] }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {items.map((item, idx) => (
        <View key={`${item.label}-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: idx === items.length - 1 ? '700' : '500',
              color: idx === items.length - 1 ? theme.text : theme.primary,
            }}
          >
            {item.label}
          </Text>
          {idx < items.length - 1 ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>/</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function MobileFilterChips({
  options,
  selected,
  onSelect,
}: {
  options: { id: string; label: string }[];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const { theme } = useTheme();
  const [internal, setInternal] = useState(options[0]?.id);
  const current = selected ?? internal;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((opt) => {
        const active = current === opt.id;
        return (
          <Pressable
            key={opt.id}
            onPress={() => {
              setInternal(opt.id);
              onSelect?.(opt.id);
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: radii.sm,
              backgroundColor: active ? theme.softMint : theme.surface,
              borderWidth: 1,
              borderColor: active ? theme.mintBorder : theme.border,
            }}
          >
            <Text style={{ color: active ? theme.primary : theme.textMuted, fontWeight: '600', fontSize: 12 }}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MobileTabs({
  tabs,
}: {
  tabs: { id: string; label: string; content: string }[];
}) {
  const { theme } = useTheme();
  const [active, setActive] = useState(tabs[0]?.id);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActive(tab.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: radii.sm,
                backgroundColor: selected ? theme.softMint : theme.surface,
                borderWidth: 1,
                borderColor: selected ? theme.mintBorder : theme.border,
              }}
            >
              <Text style={{ color: selected ? theme.primary : theme.textMuted, fontWeight: '600', fontSize: 13 }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: theme.border,
          padding: 12,
        }}
      >
        <Text style={{ color: theme.text, fontSize: 13 }}>{current?.content}</Text>
      </View>
    </View>
  );
}

export function MobileDataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: string[][];
}) {
  const { theme } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radii.lg,
          borderWidth: 1,
          borderColor: theme.border,
          overflow: 'hidden',
          minWidth: 320,
        }}
      >
        <View style={{ flexDirection: 'row', backgroundColor: theme.background, padding: 10, borderBottomWidth: 1, borderColor: theme.border }}>
          {columns.map((col) => (
            <Text key={col} style={{ flex: 1, fontSize: 11, fontWeight: '700', color: theme.textMuted, minWidth: 110 }}>
              {col.toUpperCase()}
            </Text>
          ))}
        </View>
        {rows.map((row, idx) => (
          <View
            key={`row-${idx}`}
            style={{
              flexDirection: 'row',
              padding: 10,
              borderBottomWidth: idx < rows.length - 1 ? 1 : 0,
              borderColor: theme.border,
            }}
          >
            {row.map((cell, cIdx) => (
              <Text key={`cell-${idx}-${cIdx}`} style={{ flex: 1, fontSize: 13, color: theme.text, minWidth: 110 }}>
                {cell}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function MobilePagination({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {Array.from({ length: pages }, (_, i) => {
        const n = i + 1;
        const active = n === page;
        return (
          <Pressable
            key={n}
            onPress={() => onPage(n)}
            style={{
              minWidth: 36,
              minHeight: 36,
              borderRadius: radii.sm,
              borderWidth: 1,
              borderColor: active ? theme.primary : theme.border,
              backgroundColor: active ? theme.primary : theme.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: active ? theme.white : theme.text, fontWeight: '700', fontSize: 13 }}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MobileMenu({
  label,
  items,
  onSelect,
}: {
  label: string;
  items: string[];
  onSelect?: (item: string) => void;
}) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <MobileButton label={label} tone="secondary" icon="chevron-down" onPress={() => setOpen((p) => !p)} />
      {open ? (
        <View
          style={{
            backgroundColor: theme.surface,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: theme.border,
            padding: 6,
            gap: 4,
          }}
        >
          {items.map((item) => (
            <Pressable
              key={item}
              onPress={() => {
                onSelect?.(item);
                setOpen(false);
              }}
              style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: radii.sm }}
            >
              <Text style={{ color: theme.text, fontWeight: '600', fontSize: 14 }}>{item}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function MobileSkeleton({ height = 16 }: { height?: number }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        height,
        borderRadius: radii.sm,
        backgroundColor: theme.border,
      }}
    />
  );
}

export function MobileEmpty({ title, body }: { title: string; body: string }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        padding: 20,
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.border,
        alignItems: 'center',
        gap: 6,
      }}
    >
      <Ionicons name="file-tray-outline" size={24} color={theme.primary} />
      <Text style={{ fontWeight: '700', color: theme.text, fontSize: 16 }}>{title}</Text>
      <Text style={{ color: theme.textMuted, textAlign: 'center', fontSize: 13 }}>{body}</Text>
    </View>
  );
}

export function MobileErrorState({
  title,
  body,
  retryLabel,
  onRetry,
}: {
  title: string;
  body: string;
  retryLabel: string;
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        padding: 20,
        backgroundColor: theme.surface,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: theme.error,
        alignItems: 'center',
        gap: 8,
      }}
    >
      <Ionicons name="alert-circle-outline" size={24} color={theme.error} />
      <Text style={{ fontWeight: '700', color: theme.error, fontSize: 16 }}>{title}</Text>
      <Text style={{ color: theme.textMuted, textAlign: 'center', fontSize: 13 }}>{body}</Text>
      {onRetry ? <MobileButton label={retryLabel} tone="primary" onPress={onRetry} /> : null}
    </View>
  );
}

export function MobileToast({
  message,
  tone = 'info',
  onClose,
}: {
  message: string;
  tone?: 'info' | 'success' | 'error';
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const bg =
    tone === 'success' ? theme.primary : tone === 'error' ? theme.error : theme.darkNavy;
  return (
    <View
      style={{
        backgroundColor: bg,
        borderRadius: radii.md,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <Text style={{ color: theme.white, fontSize: 13, fontWeight: '600', flex: 1 }}>{message}</Text>
      <Pressable onPress={onClose} accessibilityLabel="Dismiss">
        <Ionicons name="close" size={18} color={theme.white} />
      </Pressable>
    </View>
  );
}

export function useMobileToast() {
  const [state, setState] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const show = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => setState({ message, tone }),
    [],
  );
  const clear = useCallback(() => setState(null), []);
  return {
    message: state?.message ?? null,
    tone: state?.tone ?? 'info',
    show,
    clear,
  };
}

export function MobileDialog({
  visible,
  title,
  body,
  confirmLabel,
  onClose,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.45)',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, padding: 20, gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text }}>{title}</Text>
          <Text style={{ fontSize: 14, color: theme.textMuted }}>{body}</Text>
          <MobileButton label={confirmLabel} tone="primary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

export function MobileConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.45)',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, padding: 20, gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text }}>{title}</Text>
          <Text style={{ fontSize: 14, color: theme.textMuted }}>{body}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <MobileButton label={cancelLabel} tone="secondary" onPress={onCancel} />
            </View>
            <View style={{ flex: 1 }}>
              <MobileButton
                label={confirmLabel}
                tone="danger"
                onPress={() => {
                  onConfirm();
                  onCancel();
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function MobileDrawer({
  visible,
  title,
  children,
  onClose,
}: {
  visible: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: theme.surface,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            padding: 20,
            gap: 14,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text }}>{title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close drawer">
              <Ionicons name="close" size={22} color={theme.text} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function ScreenSection({ children }: { children: ReactNode }) {
  return <View style={{ gap: 12 }}>{children}</View>;
}

export function MobileSwitch({
  value,
  onValueChange,
  label,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  label?: string;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      style={{
        width: 48,
        height: 28,
        borderRadius: radii.pill,
        padding: 3,
        backgroundColor: value ? theme.primary : theme.border,
        alignItems: value ? 'flex-end' : 'flex-start',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 22, height: 22, borderRadius: radii.pill, backgroundColor: '#FFFFFF' }} />
    </Pressable>
  );
}

export function MobileMenuItem({
  icon,
  label,
  subtitle,
  value,
  onPress,
  trailing,
  isLast = false,
  tone = 'default',
}: {
  icon: MobileIconName;
  label: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  isLast?: boolean;
  tone?: 'default' | 'danger';
}) {
  const { theme } = useTheme();
  const accent = tone === 'danger' ? theme.danger : theme.primary;
  const iconBg = tone === 'danger' ? theme.dangerSurface : theme.surfaceMuted;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: theme.border,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: iconBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: '700',
            color: tone === 'danger' ? theme.danger : theme.text,
          }}
        >
          {label}
        </Text>
        {subtitle ? <Text style={{ fontSize: 12, color: theme.textMuted }}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted }}>{value}</Text>
      ) : null}
      {trailing ?? <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />}
    </Pressable>
  );
}
