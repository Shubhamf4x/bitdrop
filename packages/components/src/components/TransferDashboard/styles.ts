import { css } from 'react-strict-dom'
import { fontTokens, tokens } from '../../theme/tokens.css'

export const styles = css.create({
  root: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space5,
    width: '100%'
  },
  percent: {
    fontFamily: fontTokens.fontFamilyDisplay,
    fontSize: 22,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '-0.02em',
    color: tokens.colorTextPrimary
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
    gap: tokens.space25
  },
  title: {
    margin: 0,
    fontFamily: fontTokens.fontFamilyDisplay,
    fontSize: tokens.fontSizeLg,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorTextPrimary
  },
  titleComplete: {
    color: tokens.colorSuccess
  },
  stats: {
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: tokens.space25,
    columnGap: tokens.space5
  },
  stat: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 'auto',
    gap: tokens.space05
  },
  statLabel: {
    fontFamily: fontTokens.fontFamilySans,
    fontSize: tokens.fontSizeSm,
    color: tokens.colorTextMuted
  },
  statValue: {
    fontFamily: fontTokens.fontFamilySans,
    fontSize: tokens.fontSizeBase,
    fontWeight: tokens.fontWeightSemibold,
    fontVariant: 'tabular-nums',
    color: tokens.colorTextPrimary
  }
})
