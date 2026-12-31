#ifndef AppName
  #define AppName "Bitdrop"
  #define AppGuid "6D0B7C52-3A1E-4C0F-9E57-B17D209A51F4"
  #define Protocol "bitdrop"
#endif
#define AppExe "Bitdrop.exe"
#define AppUrl "https://github.com/Shubhamf4x/bitdrop"

[Setup]
AppId={{{#AppGuid}}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppName}
AppPublisherURL={#AppUrl}
AppSupportURL={#AppUrl}/issues
AppUpdatesURL={#AppUrl}/releases
VersionInfoVersion={#AppVersion}
VersionInfoDescription={#AppName} Setup
VersionInfoProductName={#AppName}
DefaultDirName={autopf}\{#AppName}
DisableWelcomePage=no
DisableDirPage=no
DisableProgramGroupPage=yes
DisableReadyPage=no
LicenseFile={#Root}\LICENSE
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename=Bitdrop-Setup
SetupIconFile={#Root}\apps\desktop\build\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
WizardStyle=modern dynamic windows11
WizardImageFile=side-100.png,side-150.png,side-200.png,side-300.png
WizardImageFileDynamicDark=side-100.png,side-150.png,side-200.png,side-300.png
WizardSmallImageFile=icon-100.png,icon-150.png,icon-200.png,icon-300.png
WizardSmallImageFileDynamicDark=icon-100.png,icon-150.png,icon-200.png,icon-300.png
ShowLanguageDialog=no
LanguageDetectionMethod=uilanguage
Compression=lzma2/max
SolidCompression=yes
LZMAUseSeparateProcess=yes
CloseApplications=force
RestartApplications=no
ChangesAssociations=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"
Name: "it"; MessagesFile: "compiler:Languages\Italian.isl"
Name: "ja"; MessagesFile: "compiler:Languages\Japanese.isl"
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
Type: filesandordirs; Name: "{app}\resources"; Check: IsUpgrade
Type: filesandordirs; Name: "{app}\locales"; Check: IsUpgrade

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#Root}\LICENSE"; DestDir: "{app}"; DestName: "Bitdrop-LICENSE.txt"; Flags: ignoreversion
Source: "{#Root}\NOTICE"; DestDir: "{app}"; DestName: "Bitdrop-NOTICE.txt"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon
Name: "{usersendto}\{#AppName}"; Filename: "{app}\{#AppExe}"

[Registry]
Root: HKCU; Subkey: "Software\Classes\{#Protocol}"; ValueType: string; ValueData: "URL:{#Protocol}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\{#Protocol}"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\{#Protocol}\shell\open\command"; ValueType: string; ValueData: """{app}\{#AppExe}"" ""%1"""

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\{#AppExe}"; Flags: nowait; Check: IsAppUpdate

[Code]
var
  Upgrade: Boolean;

function IsUpgrade: Boolean;
begin
  Result := Upgrade;
end;

function IsAppUpdate: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:appupdate|0}') = '1');
end;

function OldInstallDir: String;
begin
  Result := ExpandConstant('{param:oldinstall|{localappdata}\{#AppName}}');
end;

procedure CloseAppsIn(const Dir: String);
var
  Locator, Service, Processes, Item: Variant;
  I: Integer;
  Closed: Boolean;
begin
  Closed := False;
  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Service := Locator.ConnectServer('.', 'root\cimv2');
    Processes := Service.ExecQuery('SELECT * FROM Win32_Process WHERE ExecutablePath IS NOT NULL');
    for I := 0 to Processes.Count - 1 do
    begin
      Item := Processes.ItemIndex(I);
      if Pos(Lowercase(AddBackslash(Dir)), Lowercase(String(Item.ExecutablePath))) = 1 then
      begin
        try
          Item.Terminate(0);
          Closed := True;
        except
          Log('A running copy could not be closed: ' + GetExceptionMessage);
        end;
      end;
    end;
  except
    Log('Running copies could not be listed: ' + GetExceptionMessage);
  end;
  if Closed then Sleep(1500);
end;

function KeepOldData(const OldDir, Name: String): Boolean;
var
  Source, Target: String;
begin
  Result := True;
  Source := AddBackslash(OldDir) + Name;
  if not DirExists(Source) then Exit;
  ForceDirectories(ExpandConstant('{userappdata}\{#AppName}'));
  Target := ExpandConstant('{userappdata}\{#AppName}\') + Name;
  if DirExists(Target) then
    Target := ExpandConstant('{userappdata}\{#AppName}\legacy-') + Name;
  Result := (not DirExists(Target)) and RenameFile(Source, Target);
end;

procedure RemoveOldInstall;
var
  Dir, Updater: String;
  Code: Integer;
  Safe: Boolean;
begin
  Dir := OldInstallDir;
  Updater := AddBackslash(Dir) + 'Update.exe';
  if not (FileExists(Updater) and DirExists(AddBackslash(Dir) + 'packages')) then Exit;

  CloseAppsIn(Dir);
  Safe := KeepOldData(Dir, 'app-storage');
  Safe := KeepOldData(Dir, 'identity') and Safe;
  Safe := KeepOldData(Dir, 'pear-runtime') and Safe;
  Safe := KeepOldData(Dir, 'legacy-app-storage') and Safe;
  Safe := KeepOldData(Dir, 'legacy-identity') and Safe;
  Safe := KeepOldData(Dir, 'legacy-pear-runtime') and Safe;
  if not Safe then
  begin
    Log('The old version was left in place because its data could not be moved');
    Exit;
  end;

  if not Exec(Updater, '--uninstall -s', '', SW_HIDE, ewWaitUntilTerminated, Code) then
    Log('The old version could not be removed: ' + SysErrorMessage(Code));
  if not DelTree(Dir, True, True, True) then
    Log('Some files of the old version were left in ' + Dir);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep <> ssInstall then Exit;
  Upgrade := FileExists(ExpandConstant('{app}\{#AppExe}')) and
    FileExists(ExpandConstant('{app}\unins000.exe'));
  if Upgrade then CloseAppsIn(ExpandConstant('{app}'));
  RemoveOldInstall;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then CloseAppsIn(ExpandConstant('{app}'));
end;
