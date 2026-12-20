import { useEffect } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { BarButton, TopBar, Toast } from '../ui/Chrome';
import { Label, Title } from '../ui/Text';
import { C, GUTTER, MAX } from '../ui/theme';
import { useSession } from '../lib/session';
import { useMarket } from '../lib/market';
import { ProfileForm } from '../ui/Seller';

/** Make or change the seller profile (only the seller and PPOEESQUE see it): the seller name, country, city and a line about you. */
export default function SellerProfileScreen() {
  const { session, showToast } = useSession();
  const { profile, loadProfile } = useMarket();
  useEffect(() => { if (profile === undefined) loadProfile(); }, [profile, loadProfile]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  return (
    <View style={s.page}>
      <TopBar modal={Platform.OS === 'ios'} title="Seller profile" right={<BarButton title="Close" onPress={close} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={s.wrap}>
            {profile === undefined ? <ActivityIndicator color={C.ink} style={{ marginTop: 60 }} /> : (
              <>
                <View style={{ paddingTop: 24 }}>
                  <Label muted>{profile ? 'Your profile' : 'Before you sell'}</Label>
                  <Title size={36} style={{ marginTop: 8 }}>{profile ? 'Edit your profile' : 'Make your profile'}</Title>
                </View>
                <ProfileForm initial={profile} country={session.country} submit="Save" onSaved={() => { showToast('Profile saved'); close(); }} />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Toast />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: GUTTER }
});
