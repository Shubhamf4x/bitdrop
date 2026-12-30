import { css } from 'react-strict-dom'
import { fontTokens, tokens } from '../../theme/tokens.css'

export const styles = css.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: tokens.space9,
    paddingBottom: tokens.space9,
    paddingLeft: tokens.space11,
    paddingRight: tokens.space11,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: tokens.colorBorderStrong,
    borderRadius: tokens.radius2xl,
    backgroundColor: tokens.colorOverlayHover,
    cursor: 'pointer',
    transitionDuration: '180ms',
    transitionProperty: 'border-color, background-color, transform, padding',
    ':hover': {
      borderColor: tokens.colorInfo,
      backgroundColor: tokens.colorOverlaySelected
    }
  },
  cardActive: {
    borderColor: tokens.colorInfo,
    backgroundColor: tokens.colorInfoSubtle
  },
  cardHasFile: {
    paddingTop: tokens.space6,
    paddingBottom: tokens.space6,
    backgroundColor: 'transparent'
  },
  cardReadOnly: {
    cursor: 'default',
    ':hover': {
      borderColor: tokens.colorBorderStrong,
      backgroundColor: tokens.colorOverlayHover
    }
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    width: '100%',
    gap: tokens.space35,
    textAlign: 'center'
  },
  contentHasFile: {
    gap: tokens.space25
  },
  textStack: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.space1,
    maxWidth: 360
  },
  title: {
    fontFamily: fontTokens.fontFamilyDisplay,
    fontSize: tokens.fontSizeXl,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '-0.005em',
    color: tokens.colorTextPrimary,
    margin: 0,
    lineHeight: tokens.lineHeightSnug
  },
  titleHasFile: {
    fontSize: tokens.fontSizeBase
  },
  description: {
    fontFamily: fontTokens.fontFamilySans,
    fontSize: tokens.fontSizeMd,
    fontWeight: tokens.fontWeightRegular,
    color: tokens.colorTextMuted,
    margin: 0,
    lineHeight: tokens.lineHeightRelaxed
  },
  descriptionHasFile: {
    fontSize: tokens.fontSizeSm
  },
  link: {
    color: tokens.colorInfo,
    fontWeight: tokens.fontWeightMedium,
    textDecorationLine: 'underline'
  }
})
