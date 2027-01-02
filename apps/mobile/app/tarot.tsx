import { useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { cards } from '@mirastros-universal/react-features/cardArt'
import { Image, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useReadingMemory } from '@mirastros-universal/react-features/useReadingMemory'
import { useRitual, type Reading as SavedReading } from '@mirastros-universal/react-features/useRitual'
import { session } from '../src/services/api'
import { useAuth } from '../src/contexts/AuthContext'

export default function TarotScreen() {
  const {user, isLoading} = useAuth()
  if (isLoading) return null
  return user ? <Reading key={user.id} /> : <Redirect href="/auth/login" />
}

function Reading() {
  const router = useRouter()
  const r = useRitual(session.request, randomUUID)
  const {spread, result} = r
  const [history, toggle] = useState(false)
  const {width, height} = useWindowDimensions()
  const landscape = width > height
  const link = 'text-[#efce94] py-3 px-2'
  return <SafeAreaView style={{flex:1, backgroundColor:'#140f22', paddingHorizontal:14}}>
    <View className="flex-row items-center justify-between">
      <Text accessibilityRole="button" className={link} onPress={() => router.replace('/')}>‹ Главная</Text>
      <Text className="text-xl text-[#f6dcac]">Таро</Text>
      <Text accessibilityRole="button" className={link} disabled={r.busy}
        onPress={() => toggle(!history)}>{history ? 'Назад' : 'История'}</Text>
    </View>
    {history ? <ScrollView>
      {!r.history.length && <Text className="text-white">Здесь появятся сохранённые расклады.</Text>}
      {r.history.map(h => <Text key={h.reading_id} accessibilityRole="button" className={link}
        onPress={() => {r.show(h); toggle(false)}}>
        {new Date(h.timestamp).toLocaleDateString('ru')} · {h.question || h.cards.map(c => c.name).join(', ')}
      </Text>)}
    </ScrollView> : result ? <ScrollView>
      <Text className="text-xl text-[#efce94] mb-3">{result.question || 'Карта дня'}</Text>
      <Text className="text-white">{result.interpretation}</Text>
      {result.cards.map(c => <View key={c.id} className="rounded-xl border border-[#957443] bg-[#31192e] p-4 mt-4">
        {typeof cards[c.id] === 'number' && <Image source={cards[c.id] as number}
          accessibilityLabel={c.name} resizeMode="contain" style={{alignSelf:'center',height:198,width:126,
            marginBottom:14,transform:[{rotate:c.reversed?'180deg':'0deg'}]}} />}
        <Text className="text-[#f3bfcb]">{c.position}</Text>
        <Text className="text-lg text-[#efce94] my-2">{c.name}{c.reversed && ' · перевёрнутая'}</Text>
        <Text className="text-white leading-6">{c.interpretation}</Text>
      </View>)}
      <ReadingMemory key={result.reading_id} reading={result} update={r.updateNote} />
      <Text accessibilityRole="button" className={link} onPress={() => r.start(result)}>Продолжить вопрос ›</Text>
      <Text accessibilityRole="button" className={link} onPress={() => r.start()}>Новый расклад</Text>
    </ScrollView> : !spread ? <Text className={link} onPress={r.error ? r.reload : undefined}>
      {r.error ? r.error + ' Повторить' : 'Открываем колоду…'}
    </Text> : <View style={{flex:1, flexDirection:landscape?'row':'column'}} pointerEvents={r.busy?'none':'auto'}>
      <ScrollView style={landscape ? {width:'42%'} : {maxHeight:'44%'}} keyboardShouldPersistTaps="handled">
        {r.parent && <Text className={link} onPress={() => r.start()}>Отменить продолжение · {r.parent.question || 'Карта дня'}</Text>}
        <ScrollView horizontal>
          {r.spreads.map(s => <TouchableOpacity key={s.id} onPress={() => r.change(s.id)}
            accessibilityState={{selected:spread.id === s.id}}
            style={{borderBottomWidth:2,borderColor:s.id===spread.id?'#efce94':'transparent'}}>
            <Text className={link}>{s.title} · {s.positions.length}</Text>
          </TouchableOpacity>)}
        </ScrollView>
        <Text className="text-white my-3">{spread.description}</Text>
        {spread.id !== 'daily' && <TextInput value={r.question} onChangeText={r.ask} maxLength={1000}
          placeholder="Что вас волнует?" placeholderTextColor="#a1b7bb"
          className="text-white rounded-lg border border-[#957443] p-3" />}
        {r.error && <Text accessibilityRole="alert" className="text-white">{r.error}</Text>}
      </ScrollView>
      <View className="flex-1 px-2">
        <Text className="text-[#f3bfcb] py-3 text-center">{r.choices.length} из {spread.positions.length} · {spread.positions[r.choices.length] || 'Можно открыть'}</Text>
        <ScrollView contentContainerStyle={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6}}>
          {Array.from({length:78}, (_, i) => <TouchableOpacity key={i} accessibilityLabel={'Карта '+(i+1)}
            accessibilityState={{selected:r.choices.includes(i)}} onPress={() => r.pick(i)}
            style={{height:70,width:46,borderColor:'#efce94',borderWidth:1,borderRadius:6,
              backgroundColor:r.choices.includes(i)?'#efce94':'#552340',alignItems:'center',justifyContent:'center'}}>
            <Text style={{fontSize:24,color:r.choices.includes(i)?'#140f22':'#efce94'}}>
              {r.choices.includes(i)?r.choices.indexOf(i)+1:'✧'}
            </Text>
          </TouchableOpacity>)}
        </ScrollView>
        <TouchableOpacity disabled={!r.ready || r.busy} style={{opacity:r.ready?1:0.55}} onPress={r.submit}>
          <Text className="text-center rounded-xl my-2 p-3 bg-[#efce94] text-[#140f22]">{r.busy?'Открываем…':'Открыть расклад'}</Text>
        </TouchableOpacity>
      </View>
    </View>}
  </SafeAreaView>
}

function ReadingMemory({reading,update}:{reading:SavedReading;update:(note:string|null)=>void}) {
  const m = useReadingMemory(session.request,reading,update)
  return <View className="my-4 p-4 border border-[#957443] rounded-xl">
    <Text className="text-xl text-[#efce94]">Что изменилось?</Text>
    <TextInput multiline maxLength={1000} editable={!m.saving} value={m.note} onChangeText={m.change}
      accessibilityLabel="Личное наблюдение" placeholder="Что произошло после расклада?" placeholderTextColor="#c8b6bc"
      className="my-3 border border-[#957443] p-3 text-white rounded-xl"/>
    {m.dirty && <Text accessibilityRole="button" className="text-[#efce94] py-3" onPress={m.save}>
      {m.note.trim()?'Сохранить наблюдение':'Удалить наблюдение'}</Text>}
    {!!m.message && <Text className="text-white">{m.message}</Text>}
    <Text className="text-white">{m.hint}</Text>
    <Text accessibilityRole="button" disabled={m.dirty || m.saving} onPress={m.compare}
      className="text-[#efce94] py-3">{m.label}</Text>
    {m.matches?.length===0 && <Text className="text-white">{m.empty}</Text>}
    {m.matches?.map(match => <View key={match.key} className="py-2">
      <Text className="text-[#efce94]">{match.date} · {match.reason}</Text>
      <Text className="text-white my-2">{match.excerpt}</Text>
      <Text className="text-[#f3bfcb]">{match.prompt}</Text>
    </View>)}
  </View>
}
