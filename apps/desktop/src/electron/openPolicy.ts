const PROGRAM_EXTENSIONS = new Set(
  (
    'exe com bat cmd scr pif cpl msc msi msp mst msix msixbundle appx appxbundle appinstaller ' +
    'application appref-ms gadget lnk url website scf inf reg job ps1 psm1 ps1xml psc1 vbs vbe ' +
    'js jse wsf wsh wsc sct hta chm hlp jar jnlp py pyw pyz pyzw rdp settingcontent-ms ' +
    'library-ms search-ms searchconnector-ms theme themepack deskthemepack diagcab xll iso img ' +
    'html htm xhtml xht shtml mht mhtml svg xsl msu docm dotm xlsm xltm xlam xlsb pptm potm ppam ' +
    'ppsm sldm one onepkg accde accda mde ade adp slk iqy oqy vhd vhdx app command tool terminal pkg dmg mpkg workflow desktop sh run appimage deb rpm'
  ).split(' ')
)

export function isProgramFile(filePath: string): boolean {
  const name = filePath.replace(/[. ]+$/, '')
  const dot = name.lastIndexOf('.')
  return dot >= 0 && PROGRAM_EXTENSIONS.has(name.slice(dot + 1).toLowerCase())
}
