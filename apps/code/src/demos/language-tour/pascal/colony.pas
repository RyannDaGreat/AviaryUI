{ Penguin colony census: total, largest colony, and a status label per colony. }
program Colony;

{$mode objfpc}{$H+}

uses
  SysUtils;

type
  TColony = record
    Name: string;
    Birds: Integer;
  end;

const
  Colonies: array[0..3] of TColony = (
    (Name: 'Ross Point';  Birds: 1240),
    (Name: 'Cape Ardent'; Birds: 860),
    (Name: 'Shelf Rock';  Birds: 2310),
    (Name: 'Little Floe'; Birds: 95));

function Status(Birds: Integer): string;
begin
  if Birds >= 1000 then Result := 'thriving'
  else if Birds >= 200 then Result := 'stable'
  else Result := 'fragile';
end;

var
  I, Total, Largest: Integer;
begin
  Total := 0;
  Largest := 0;
  for I := Low(Colonies) to High(Colonies) do
  begin
    Total := Total + Colonies[I].Birds;
    if Colonies[I].Birds > Colonies[Largest].Birds then Largest := I;
    WriteLn(Format('%-12s %5d  %s', [Colonies[I].Name, Colonies[I].Birds, Status(Colonies[I].Birds)]));
  end;
  WriteLn('Total: ', Total);
  WriteLn('Largest: ', Colonies[Largest].Name, ' (', Colonies[Largest].Birds, ')');
end.
