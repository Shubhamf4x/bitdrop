import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { linkifyText } from '@bitdrop/domain'
import { CheckIcon, CopyIcon, MessageSquareIcon } from '../../icons'
import { APP_FONT_FAMILY, useTheme } from '../../theme'
import { Button } from '../Button'
import { LinkRow } from '../LinkRow'

const TEXT_CLAMP_LINES = 5

export interface ReceivedTextRowProps {
  content: string
  isFirst?: boolean
  copied: boolean
  subtitleLabel: string
  copyLabel: string
  copiedLabel: string
  showMoreLabel: string
  showLessLabel: string
  onCopy: () => void
  onOpenLink: (url: string) => void
}

export function ReceivedTextRow({
  content,
  isFirst = false,
  copied,
  subtitleLabel,
  copyLabel,
  copiedLabel,
  showMoreLabel,
  showLessLabel,
  onCopy,
  onOpenLink
}: ReceivedTextRowProps) {
  const { theme } = useTheme()
  const c = theme.colors
  const [expanded, setExpanded] = useState(false)
  const [fullLineCount, setFullLineCount] = useState<number | null>(null)

  const overflowing = fullLineCount !== null && fullLineCount > TEXT_CLAMP_LINES
  const numberOfLines =
    fullLineCount === null || expanded || !overflowing ? undefined : TEXT_CLAMP_LINES

  return (
    <LinkRow
      bare
      alignTop
      isFirst={isFirst}
      icon={<MessageSquareIcon size={18} color={c.colorInfo} />}
      iconBackground={c.colorInfoSubtle}
      label={content}
      labelNode={
        <View>
          <Text
            style={[styles.font, styles.textBody, { color: c.colorTextPrimary }]}
            numberOfLines={numberOfLines}
            onTextLayout={(e) => {
              if (fullLineCount === null) setFullLineCount(e.nativeEvent.lines.length)
            }}
          >
            {linkifyText(content).map((seg, i) =>
              seg.url ? (
                <Text
                  key={i}
                  accessibilityRole='link'
                  style={[styles.font, styles.link, { color: c.colorInfo }]}
                  onPress={() => onOpenLink(seg.url as string)}
                >
                  {seg.text}
                </Text>
              ) : (
                seg.text
              )
            )}
          </Text>
          {overflowing ? (
            <Text
              style={[styles.font, styles.showMore, { color: c.colorInfo }]}
              onPress={() => setExpanded((v) => !v)}
            >
              {expanded ? showLessLabel : showMoreLabel}
            </Text>
          ) : null}
        </View>
      }
      subtitle={subtitleLabel}
      subtitleTone='faint'
      trailing={
        <Button
          size='sm'
          variant={copied ? 'success' : 'ghost'}
          iconOnly
          aria-label={copied ? copiedLabel : copyLabel}
          icon={
            copied ? (
              <CheckIcon size={16} color={c.colorSuccess} />
            ) : (
              <CopyIcon size={16} color={c.colorTextSecondary} />
            )
          }
          onClick={onCopy}
        />
      }
    />
  )
}

const styles = StyleSheet.create({
  font: { fontFamily: APP_FONT_FAMILY },
  textBody: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500'
  },
  showMore: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4
  },
  link: {
    textDecorationLine: 'underline'
  }
})
